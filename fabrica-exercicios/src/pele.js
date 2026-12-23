// Materiais do manequim: pele, camada muscular interna, roupa e olhos (GLSL sobre os materiais do three.js).
import * as THREE from 'three';

/** Recorte da roupa em coordenadas de repouso: > 0 dentro do tecido (em metros até a barra). */
const GLSL_ROUPA = `
  uniform float uTop;
  float maxSuave(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return max(a, b) + h * h * k * 0.25; }
  float minSuave(float a, float b, float k){ return -maxSuave(-a, -b, k); }
  float shortSD(vec3 p){
    float barra = p.y - (0.690 + 0.10 * (abs(p.x) - 0.11));
    float cos_ = 1.030 - 0.14 * max(p.z, 0.0) - p.y;
    return min(barra, cos_);
  }
  float topSD(vec3 p){
    if (uTop < 0.5) return -1.0;
    float ax = abs(p.x), frente = smoothstep(-0.02, 0.03, p.z);
    float base = p.y - 1.232;
    // decote em U na frente; costas em nadador
    vec2 d = vec2(ax / mix(0.074, 0.080, frente), max(0.0, mix(1.500, 1.505, frente) - p.y) / mix(0.075, 0.098, frente));
    float decote = (length(d) - 1.0) * 0.06;
    float cx = mix(0.188, 0.186, frente), rx = mix(0.078, 0.064, frente);
    vec2 c = vec2((cx - ax) / rx, max(0.0, 1.475 - p.y) / mix(0.150, 0.118, frente));
    float cava = ax > cx ? (1.475 - p.y - mix(0.150, 0.118, frente)) : (length(c) - 1.0) * 0.07;
    return min(0.212 - ax, minSuave(base, minSuave(decote, cava, 0.012), 0.004)); // o limite lateral deixa os braços de fora
  }
  float roupaSD(vec3 p){ return max(shortSD(p), topSD(p)); }`;

export const GLSL_RUIDO = `
  float h31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float ruido(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float bola(vec3 p, vec3 c, vec3 r){ return 1.0 - smoothstep(0.55, 1.0, length((p - c) / r)); }`;

/** Perturba a normal a partir de uma altura (em metros) já amostrada na tela. */
export const GLSL_RELEVO = `
  vec3 relevo(vec3 pos, vec3 n, float h, vec2 extra){
    vec3 dx = dFdx(pos), dy = dFdy(pos), r1 = cross(dy, n), r2 = cross(n, dx);
    float det = dot(dx, r1) * (gl_FrontFacing ? 1.0 : -1.0);
    vec2 dh = vec2(dFdx(h), dFdy(h)) + extra;
    vec3 g = sign(det) * (dh.x * r1 + dh.y * r2);
    // em ângulo rasante a derivada na tela explode: limita a inclinação
    float lim = abs(det) * 0.85, t = length(g); g *= t > lim ? lim / t : 1.0;
    return normalize(abs(det) * n - g * smoothstep(0.02, 0.30, abs(dot(normalize(pos), n))));
  }`;

/** Lê o mapa muscular: relevo, tendão, fibras e destaque de cada músculo. */
const GLSL_MUSCULO = `
  uniform sampler2D uMapa, uIds, uTabela; uniform vec3 uPrim, uSec, uMusculo, uFascia, uTendao; uniform float uBrilho, uFundo;
  struct Musculo { vec3 cor; float altura; vec3 luz; float ativo, miolo; vec2 grad; };
  Musculo lerMusculo(vec2 uv, vec3 rep){
    Musculo m;
    vec4 t = texture2D(uMapa, uv);
    // destaque interpolado à mão entre os quatro pixels vizinhos (número do músculo não pode ser misturado)
    vec2 tam = vec2(textureSize(uIds, 0)), q = uv * tam - 0.5, f = fract(q); ivec2 b = ivec2(floor(q)), lim = ivec2(tam) - 1;
    vec4 a = vec4(0.0); float musc = 0.0; vec3 id0 = texelFetch(uIds, clamp(b + ivec2(step(0.5, f)), ivec2(0), lim), 0).rgb;
    for (int k = 0; k < 4; k++) {
      ivec2 o = ivec2(k & 1, k >> 1); int id = int(texelFetch(uIds, clamp(b + o, ivec2(0), lim), 0).r * 255.0 + 0.5);
      float w = (k & 1) == 1 ? f.x : 1.0 - f.x; w *= (k >> 1) == 1 ? f.y : 1.0 - f.y;
      a += w * texelFetch(uTabela, ivec2(id, 0), 0); musc += w * (id > 0 ? 1.0 : 0.0);
    }
    float lat = (t.b - 0.5) * 128.0, alt = t.r, tend = t.g;                     // lat em milímetros
    int fundo = int(id0.g * 255.0 + 0.5);
    if (uFundo > 0.5 && fundo > 0) { a = texelFetch(uTabela, ivec2(fundo, 0), 0); lat = (id0.b - 0.5) * 128.0; alt = 0.85; tend = 0.0; musc = 1.0; }
    float ond = ruido(rep * 90.0) * 2.4, larg = fwidth(lat);
    float fino = 0.5 + 0.5 * sin(lat * 2.6 + ond), grosso = 0.5 + 0.5 * sin(lat * 0.95 + ond * 0.8 + 1.0);
    fino = mix(0.5, fino, 1.0 - smoothstep(0.5, 1.6, larg)); grosso = mix(0.5, grosso, 1.0 - smoothstep(1.4, 4.0, larg));
    float fib = mix(fino, grosso, 0.45);
    float sulco = 1.0 - smoothstep(0.32, 0.78, alt);
    float ativo = clamp(a.r + a.g, 0.0, 1.0);
    vec3 carne = mix(uMusculo, uPrim, a.r); carne = mix(carne, uSec, a.g * (1.0 - a.r));
    carne *= mix(mix(0.62, 0.50, ativo), 1.18, fib) * mix(0.92, 1.08, ruido(rep * 35.0));
    vec3 tendao = mix(uTendao, carne, 0.16 + 0.22 * fib);
    vec3 cor = mix(carne, tendao, smoothstep(0.25, 0.85, tend) * mix(0.92, 0.72, ativo));
    cor *= mix(1.0, 0.36, sulco);
    vec3 fascia = uFascia * mix(0.86, 1.05, ruido(rep * vec3(60.0, 160.0, 60.0)));
    m.ativo = ativo; m.miolo = smoothstep(0.33, 0.60, alt); // miolo: some aos poucos nos sulcos da borda
    m.cor = mix(fascia, cor, smoothstep(0.35, 0.65, musc));
    m.altura = fib * 0.00035 * (1.0 - tend * 0.6) * musc * (1.0 - smoothstep(0.12, 0.55, larg));
    m.grad = (vec2(texture2D(uMapa, uv + dFdx(uv)).r, texture2D(uMapa, uv + dFdy(uv)).r) - alt) * 0.0065 * step(0.33, alt);
    m.luz = (uPrim * a.r + uSec * a.g * 0.45) * uBrilho * mix(0.35, 1.2, fib) * (1.0 - 0.85 * sulco) * (1.0 - 0.6 * tend);
    return m;
  }`;

const VERTICE = [['#include <common>', `#include <common>
    attribute vec2 aUV; attribute vec4 aAtiv; varying vec2 vUVm; varying vec4 vAtiv; varying vec3 vRep; attribute vec3 aRep; uniform float uFlex;`],
['#include <begin_vertex>', `#include <begin_vertex>
    transformed += objectNormal * aAtiv.z * uFlex; vUVm = aUV; vAtiv = aAtiv; vRep = aRep;`]];

/** Sob tecido opaco a pele encolhe para dentro: nunca atravessa a roupa nem deixa furo. */
const ENCOLHE = [['#include <begin_vertex>', `#include <begin_vertex>
    transformed -= objectNormal * 0.014 * smoothstep(0.002, 0.022, roupaSD(aRep)) * (1.0 - smoothstep(0.03, 0.22, max(aAtiv.x, aAtiv.y)));`]];

const trocar = (txt, pares) => pares.reduce((t, [a, b]) => { if (!t.includes(a)) throw new Error(`shader sem ${a}`); return t.replace(a, b); }, txt);

/** Quanto a pele se abre em cada ponto: janela sobre os músculos ativos ou corpo todo (uRaio). */
const GLSL_JANELA = `
  uniform float uJanela, uRaio;
  float abertura(vec3 p, vec4 at, float n){
    float j = smoothstep(0.12, 0.62, max(at.x, at.y) + (n - 0.5) * 0.06) * uJanela;
    // cabeça, mãos e pés continuam com pele
    float corpo = (1.0 - smoothstep(1.500, 1.560, p.y - 0.35 * max(p.z, 0.0))) * at.w;
    return max(j * at.w, corpo * uRaio);
  }
  // A roupa só fica transparente sobre o músculo trabalhado, nunca no corpo todo.
  float transparencia(vec4 at){ return smoothstep(0.22, 0.70, max(at.x, at.y)) * uJanela; }`;

export function materialPele(uni, cor) {
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.56, metalness: 0, clearcoat: 0.10, clearcoatRoughness: 0.55 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = trocar(trocar(s.vertexShader, ENCOLHE), VERTICE).replace('void main() {', `${GLSL_ROUPA}\nvoid main() {`);
    s.fragmentShader = trocar(s.fragmentShader, [['#include <common>', `#include <common>
        uniform vec3 uPele, uCabelo, uLabio, uTecido; uniform float uHomem; varying vec2 vUVm; varying vec4 vAtiv; varying vec3 vRep;
        ${GLSL_ROUPA}${GLSL_RUIDO}${GLSL_RELEVO}${GLSL_MUSCULO}${GLSL_JANELA}${GLSL_COURO}
        float gAbre, gAltura, gPano; vec3 gLuz; vec2 gGrad;`],
    ['#include <color_fragment>', `
        vec3 p = vRep, ps = vec3(abs(p.x), p.yz);
        float n1 = ruido(p * 28.0), n2 = ruido(p * 130.0), n3 = ruido(p * 520.0);
        float sd = roupaSD(p);
        float tecido = smoothstep(0.003, 0.006, sd), jan = vUVm.x < -0.5 ? 0.0 : abertura(p, vAtiv, n1);
        gAbre = max(jan, tecido); gPano = 0.0;
        // ---- pele: tom, manchas suaves e áreas mais coradas
        vec3 pele = uPele * (0.93 + 0.10 * n1 + 0.05 * n2 + 0.05 * (n3 - 0.5));
        float corado = 0.55 * bola(ps, vec3(0.112, 0.505, 0.050), vec3(0.045, 0.055, 0.05)) + 0.5 * bola(ps, vec3(0.044, 1.645, 0.105), vec3(0.030, 0.024, 0.04))
          + 0.5 * bola(ps, vec3(0.0, 1.655, 0.145), vec3(0.018, 0.018, 0.03)) + 0.6 * bola(ps, vec3(0.082, 1.680, 0.03), vec3(0.02, 0.04, 0.04));
        pele = mix(pele, pele * vec3(1.08, 0.80, 0.76), corado * 0.7);
        ${cor}
        gGrad = vec2(0.0); gLuz = vec3(0.0); gAltura = n3 * 0.00010 + n2 * 0.00012;
        vec3 final = pele;
        if (gAbre > 0.002) {
          Musculo m = lerMusculo(vUVm, p);
          // fora do músculo trabalhado a pele (ou o tecido) volta quase inteira; na vista de corpo todo, não
          float viz = mix(0.05, 1.0, max(m.ativo * m.miolo, uRaio * (1.0 - tecido)));
          gPano = tecido * (1.0 - viz); // coberto pela roupa: cor, relevo e brilho de tecido
          m.cor = mix(m.cor, uTecido * (0.94 + 0.10 * n3), gPano); gAbre *= mix(viz, 1.0, tecido);
          float borda = smoothstep(0.05, 0.45, gAbre) * (1.0 - smoothstep(0.45, 0.95, gAbre));
          final = mix(pele, m.cor, gAbre); final = mix(final, pele * vec3(1.12, 0.80, 0.74), borda * 0.25);
          gLuz = m.luz * gAbre * (1.0 - gPano); gAltura = mix(gAltura, m.altura, gAbre) * (1.0 - gPano); gGrad = m.grad * gAbre * (1.0 - gPano);
        }
        diffuseColor.rgb = final;`],
    ['#include <normal_fragment_maps>', `
        normal = relevo(-vViewPosition, normal, gAltura, gGrad);`],
    ['#include <roughnessmap_fragment>', `float roughnessFactor = mix(mix(roughness, 0.50, gAbre), 0.78, gPano);`],
    ['#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.clearcoat *= 1.0 - gPano;`],
    ['#include <emissivemap_fragment>', `
        totalEmissiveRadiance += gLuz;
        // espalhamento de luz sob a pele, aproximado: contorno levemente avermelhado
        float ndv = 1.0 - abs(dot(normalize(vViewPosition), normal));
        totalEmissiveRadiance += uPele * vec3(0.16, 0.045, 0.030) * ndv * ndv * (1.0 - gAbre);
        // pele translúcida por cima do músculo
        totalEmissiveRadiance += uPele * 0.30 * pow(ndv, 3.0) * gAbre * (1.0 - gPano);`]]);
  };
  return mat;
}

export function materialRoupa(uni) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, transparent: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = trocar(s.vertexShader, VERTICE);
    s.fragmentShader = trocar(s.fragmentShader, [['#include <common>', `#include <common>
        uniform vec3 uTecido, uFaixa; varying vec2 vUVm; varying vec4 vAtiv; varying vec3 vRep;
        ${GLSL_ROUPA}${GLSL_RUIDO}${GLSL_RELEVO}${GLSL_JANELA}
        float gAlt;`],
    ['#include <color_fragment>', `
        vec3 p = vRep; float sd = roupaSD(p), aa = fwidth(sd) + 1e-6; if (sd < -aa) discard;
        float w = fwidth(p.y) + 1e-5, ehTop = step(shortSD(p), topSD(p));
        float cintura = 1.030 - 0.14 * max(p.z, 0.0) - p.y;
        vec3 cor = uTecido * (0.94 + 0.10 * ruido(p * 700.0));
        float faixa = (1.0 - ehTop) * (1.0 - smoothstep(0.030 - w, 0.030 + w, cintura)) + ehTop * (1.0 - smoothstep(0.026 - w, 0.026 + w, p.y - 1.232));
        cor = mix(cor, uTecido * 1.45, faixa);
        float vivo = faixa * smoothstep(0.012 - w, 0.012 + w, ehTop > 0.5 ? p.y - 1.232 : cintura) * (1.0 - smoothstep(0.019 - w, 0.019 + w, ehTop > 0.5 ? p.y - 1.232 : cintura));
        cor = mix(cor, uFaixa, vivo);
        float costura = 1.0 - smoothstep(0.0, 0.0016, abs(sd - 0.010)); cor *= 1.0 - 0.35 * costura * (1.0 - faixa);
        gAlt = smoothstep(0.0, 0.004, sd) * 0.0016 - costura * 0.0004 + 0.0011 * ruido(vec3(p.x * 26.0, p.y * 60.0, p.z * 26.0)) * (1.0 - faixa);
        diffuseColor.rgb = cor * smoothstep(-0.002, 0.005, sd);
        float ab = transparencia(vAtiv);
        diffuseColor.a = (1.0 - 0.92 * smoothstep(0.02, 0.8, ab)) * smoothstep(-aa, aa, sd);`],
    ['#include <normal_fragment_maps>', 'normal = relevo(-vViewPosition, normal, gAlt, vec2(0.0));']]);
  };
  return mat;
}

export function materialOlho(uni) {
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = trocar(s.vertexShader, [['#include <common>', '#include <common>\nattribute vec3 aOlho; varying vec3 vOlho;'], ['#include <begin_vertex>', '#include <begin_vertex>\nvOlho = aOlho;']]);
    s.fragmentShader = trocar(s.fragmentShader, [['#include <common>', `#include <common>\nvarying vec3 vOlho; ${GLSL_RUIDO}`], ['#include <color_fragment>', `
        vec3 e = normalize(vOlho); float r = acos(clamp(e.z, -1.0, 1.0)), a = atan(e.y, e.x);
        vec3 iris = mix(vec3(0.060, 0.028, 0.012), vec3(0.17, 0.085, 0.035), ruido(vec3(a * 9.0, r * 14.0, 1.0)));
        iris *= mix(1.0, 0.30, smoothstep(0.36, 0.47, r));
        vec3 c = mix(iris, vec3(0.80, 0.76, 0.72), smoothstep(0.45, 0.50, r));
        c = mix(vec3(0.012), c, smoothstep(0.17, 0.20, r));
        c *= mix(0.55, 1.0, 1.0 - smoothstep(0.05, 0.55, e.y)); // sombra da pálpebra
        diffuseColor.rgb = c;`]]);
  };
  return mat;
}

/** Linha do cabelo em coordenadas de repouso: > 0 dentro do couro cabeludo (em metros). */
export const GLSL_COURO = `
  float couroSD(vec3 p){
    float z = p.z, ax = abs(p.x);
    float l = mix(1.590, 1.612, smoothstep(-0.095, -0.060, z));           // nuca
    l = mix(l, 1.700, smoothstep(-0.052, -0.022, z));                     // atrás e por cima da orelha
    l = mix(l, uHomem > 0.5 ? 1.672 : 1.690, smoothstep(0.018, 0.026, z)); // costeleta
    l = mix(l, 1.722, smoothstep(0.040, 0.054, z));                       // têmpora
    l = mix(l, (uHomem > 0.5 ? 1.7600 : 1.7530) - 0.10 * max(0.0, 0.016 - ax) - 0.12 * max(0.0, ax - 0.045), smoothstep(0.058, 0.084, z)); // testa
    l = mix(l, 1.712, smoothstep(0.0765, 0.0785, ax) * step(z, 0.05));     // orelha fica de fora
    return p.y - l;
  }`;

/** Desenho do rosto em coordenadas de repouso: sobrancelha (altura, arco, espessura, força) e boca [altura, meia altura, força]. */
const rosto = (alt, arco, esp, forca, boca, extra) => `
        { // lábios
          vec2 b = vec2(ps.x / 0.0290, (p.y - ${boca[0]}) / (${boca[1]} * (1.0 - 0.55 * smoothstep(0.35, 1.0, ps.x / 0.029))));
          pele = mix(pele, uLabio * (0.90 + 0.2 * n2), (1.0 - smoothstep(0.62, 1.05, length(b))) * step(0.08, p.z) * ${boca[2]});
        }
        { // sobrancelha: fios inclinados, afinando para fora
          float bx = ps.x, u = clamp((bx - 0.012) / 0.044, 0.0, 1.0);
          float by = ${alt} + ${arco} * sin(u * 2.5) - 0.0030 * smoothstep(0.6, 1.0, u), e = ${esp} * (0.55 + 0.45 * smoothstep(0.0, 0.3, u)) * (1.0 - 0.75 * u * u);
          float fio = ruido(vec3((ps.x + p.y * 0.8) * 1100.0, (p.y - ps.x * 0.5) * 260.0, 3.0));
          float dentro = smoothstep(0.009, 0.015, bx) * (1.0 - smoothstep(0.050, 0.058, bx)) * step(0.05, p.z);
          pele = mix(pele, uCabelo, dentro * (1.0 - smoothstep(0.5, 1.2, abs(p.y - by) / e)) * mix(0.45, 1.0, fio) * ${forca});
        }
        { // couro cabeludo sob os fios
          float c = couroSD(p) + (n2 - 0.5) * 0.008; pele = mix(pele, uCabelo * 1.3, smoothstep(-0.007, 0.010, c) * step(1.58, p.y) * 0.85);
        }${extra}`;
export const COR_ROSTO = {
  homem: rosto('1.7045', '0.0045', '0.0050', '0.95', ['1.6110', '0.0160', '0.45'], `
        { // barba por fazer
          float b = smoothstep(1.655, 1.635, p.y + 0.35 * max(0.0, 0.10 - p.z)) * smoothstep(1.555, 1.585, p.y) * smoothstep(-0.005, 0.03, p.z);
          b *= 1.0 - bola(ps, vec3(0.0, 1.618, 0.135), vec3(0.030, 0.012, 0.05));
          pele = mix(pele, uCabelo * 1.6, b * (0.16 + 0.22 * n3));
        }`),
  mulher: rosto('1.7055', '0.0060', '0.0036', '0.85', ['1.6310', '0.0145', '0.65'], ''),
};

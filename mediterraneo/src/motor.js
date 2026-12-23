// Motor 3D: relevo real + agua por nivel (bacias) + agua simulada + camera + textos.
import * as THREE from '../vendor/three.module.min.js';
export { THREE };
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const suave = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const janela = (t, a, b, f = 0.6) => suave(a, a + f, t) * (1 - suave(b - f, b, t));
export const num = (x, c = 0) => x.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });

const GLSL = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
uniform vec3 uSol, uNeblina; uniform float uNebIni, uNebFim, uTempo;
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
vec3 ceu(vec3 d){ float k = clamp(d.y, 0., 1.); return mix(uNeblina*1.05, uNeblina*vec3(.35,.5,.75), pow(k,.55)); }
vec3 saida(vec3 c, float dist){
  float f = smoothstep(uNebIni, uNebFim, dist); c = mix(c, uNeblina, f*.96);
  c *= .62; c = (c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  return pow(clamp(c,0.,1.), vec3(1./2.2)); }
`;
const VERT_REG = /* glsl */`
precision highp float; precision highp sampler2D;
attribute float saia; uniform sampler2D tHv; uniform vec2 uTam; uniform float uEsc, uBase; varying vec2 vUv; varying vec3 vP; varying float vSaia, vAlt;
uniform float uTampao; uniform vec4 uGeo; // lon0, dlon, y merc
float latDe(float v){ float t = uGeo.z + uGeo.w*v; return degrees(atan(sinh(t))); }
float tampao(float h, vec2 uv){ if(uTampao < 0.) return h; float lo = uGeo.x + uGeo.y*uv.x, la = latDe(uv.y);
  if(la<35.6||la>36.3||abs(lo+5.75)>.6) return h;
  float c = 25. - 560.*pow((lo+5.75)/.24,2.) - 700.*pow(uTampao,1.6)*exp(-pow((la-35.945)/(.025+.16*uTampao),2.)); return max(h,c); }
`;

export class Motor {
  constructor(largura = 1920, altura = 1080, op = {}) { this.op = op;
    this.L = largura; this.A = altura; this.k = largura / 1920;
    this.r = new THREE.WebGLRenderer({ antialias: op.msaa ?? true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.r.setPixelRatio(1); this.r.setSize(largura, altura, false);
    this.r.outputColorSpace = THREE.LinearSRGBColorSpace; this.r.toneMapping = THREE.NoToneMapping;
    this.tela = document.createElement('canvas'); this.tela.width = largura; this.tela.height = altura;
    this.c = this.tela.getContext('2d', { alpha: false });
    this.cam = new THREE.PerspectiveCamera(35, largura / altura, 0.02, 400);
    this.comum = { uSol: { value: new THREE.Vector3(0, 1, 0) }, uNeblina: { value: new THREE.Vector3() }, uNebIni: { value: 40 }, uNebFim: { value: 160 }, uTempo: { value: 0 } };
    this.reg = {}; this.sim = {}; this.textos = true;
    this.fundoCena = new THREE.Scene();
    this.fundo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { ...this.comum, uInv: { value: new THREE.Matrix4() }, uEstudio: { value: 0 } }, depthTest: false, depthWrite: false,
      vertexShader: `varying vec2 q; void main(){ q=position.xy; gl_Position=vec4(position.xy,1.,1.); }`,
      fragmentShader: GLSL + `uniform mat4 uInv; uniform float uEstudio; varying vec2 q; void main(){ vec4 a=uInv*vec4(q,1.,1.); vec3 d=normalize(a.xyz/a.w-cameraPosition);
        vec3 s=ceu(vec3(d.x,d.y,d.z)); vec3 e=mix(vec3(.004,.011,.022),vec3(.022,.05,.085),exp(-dot(q*vec2(.8,1.)-vec2(0.,.15),q*vec2(.8,1.)-vec2(0.,.15))*1.4));
        gl_FragColor=vec4(mix(saida(s,0.),pow(e,vec3(1./2.2)),uEstudio),1.); }` }));
    this.fundo.frustumCulled = false; this.fundoCena.add(this.fundo);
  }
  async carregar(base = './') {
    const F = [['BC', 500], ['BC', 600], ['BC', 700], ['B', 400], ['B', 500], ['B', 600]];
    await Promise.all(F.map(async ([f, w]) => { const ff = new FontFace(f, `url(${base}vendor/barlow${f === 'BC' ? '-condensed' : ''}-latin-${w}-normal.woff2)`, { weight: w }); await ff.load(); document.fonts.add(ff); }));
    this.info = await (await fetch(base + 'dados/info.json')).json(); this.curva = await (await fetch(base + 'dados/curva.json')).json();
    this.brasil = await (await fetch(base + 'dados/brasil.json')).json(); this.base = base; this.ruido = texRuido(); this.onda = texOnda(this.ruido);
  }
  async tex(url, linear = true) {
    const b = await createImageBitmap(await (await fetch(this.base + url)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
    if (linear) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = this.op.aniso ?? 2; } else { t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.NearestFilter; }
    return t;
  }
  async regiao(nome) {
    if (this.reg[nome]) return this.reg[nome];
    const i = this.info[nome], raw = new Int16Array(await (await fetch(`${this.base}dados/${nome}_h.bin`)).arrayBuffer());
    const alt = Float32Array.from(raw), tH = texFloat(alt, i.w, i.h);
    const gx = this.op.malha ?? 760, gy = Math.round(gx * i.h / i.w), tHv = texFloat(reduz(alt, i.w, i.h, gx + 1, gy + 1), gx + 1, gy + 1);
    const [luz, cor, bac] = await Promise.all([this.tex(`dados/${nome}_luz.png`), this.tex(`dados/${nome}_cor.jpg`), nome === 'med' ? this.tex('dados/med_bacia.png', false) : null]);
    const esc = i.larg / (i.w * i.kmpx) / 1000 * i.exag, tam = new THREE.Vector2(i.larg, i.larg * i.h / i.w), n = 256 * 2 ** i.z;
    const geo = { x0: i.x0, y0: i.y0, n, w: i.w, h: i.h };
    const U = { ...this.comum, tH: { value: tH }, tHv: { value: tHv }, tLuz: { value: luz }, tCor: { value: cor }, tRu: { value: this.ruido }, tOn: { value: this.onda }, tBac: { value: bac || this.ruido }, uTemBac: { value: bac ? 1 : 0 },
      uTam: { value: tam }, uEsc: { value: esc }, uBase: { value: (nome === 'gib' ? -2600 : -6200) * esc }, uTampao: { value: -1 },
      uGeo: { value: new THREE.Vector4(i.x0 / n * 360 - 180, i.w / n * 360, Math.PI * (1 - 2 * i.y0 / n), -2 * Math.PI * i.h / n) },
      uSal: { value: 0 }, uNiv: { value: new THREE.Vector3(0, 0, 0) }, uSalmoura: { value: 0 }, uAgSaia: { value: 1 }, uDet: { value: nome === 'med' ? 0.5 : 1 }, uEspuma: { value: 0 }, uSombra: { value: 1 },
      tA: { value: null }, tB: { value: null }, uMix: { value: 0 }, uSimEsc: { value: new THREE.Vector2(1, 1) }, uFluxo: { value: 0 } };
    const g = malha(gx, gy), R = { nome, info: i, alt, esc, tam, geo, U, grupo: new THREE.Group() };
    const sup = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT_REG + VERT_SUP, fragmentShader: GLSL + CABECA + FRAG_SUP }));
    sup.frustumCulled = false; R.grupo.add(sup);
    R.pos = (lon, lat, altm) => { const x = (lon + 180) / 360 * n, y = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n; const u = (x - i.x0) / i.w, v = (y - i.y0) / i.h;
      const h = altm === undefined ? alt[clamp(Math.round(v * i.h), 0, i.h - 1) * i.w + clamp(Math.round(u * i.w), 0, i.w - 1)] : altm; return new THREE.Vector3((u - .5) * tam.x, h * esc, (v - .5) * tam.y); };
    R.alturaEm = (lon, lat) => R.pos(lon, lat).y / esc;
    return this.reg[nome] = R;
  }
  async simulacao(nome) {
    if (this.sim[nome]) return this.sim[nome];
    const R = await this.regiao(nome), j = await (await fetch(`${this.base}dados/${nome}_sim.json`)).json();
    const tam = j.w * j.h * 8, S = { j, R, cache: new Map() };
    S.quadro = async k => { k = clamp(k, 0, j.quadros - 1) | 0; if (S.cache.has(k)) return S.cache.get(k);
      const b = await (await fetch(`${this.base}dados/${nome}_sim.bin`, { headers: { Range: `bytes=${k * tam}-${(k + 1) * tam - 1}` } })).arrayBuffer();
      const t = new THREE.DataTexture(new Uint16Array(b), j.w, j.h, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
      S.cache.set(k, t); if (S.cache.size > 12) { const p = S.cache.keys().next().value; S.cache.get(p).dispose(); S.cache.delete(p); } return t; };
    S.ir = async q => { q = clamp(q, 0, j.quadros - 1.001); const a = Math.floor(q), U = R.U; U.tA.value = await S.quadro(a); U.tB.value = await S.quadro(a + 1); U.uMix.value = q - a; U.uFluxo.value = 1;
      U.uSimEsc.value.set(R.info.w / (j.w * 3), R.info.h / (j.h * 3)); const l = v => lerp(v[a], v[Math.min(a + 1, v.length - 1)], q - a); if (nome === 'gib') U.uTampao.value = l(j.erosao);
      return { sv: l(j.sv), vel: l(j.vel), hora: q / (j.quadros - 1) * j.horas }; };
    return this.sim[nome] = S;
  }
  ceu({ sol, cor = [.55, .66, .74], ini = 30, fim = 90, estudio = 0 }) { this.comum.uSol.value.set(...sol).normalize(); this.comum.uNeblina.value.set(...cor); this.comum.uNebIni.value = ini; this.comum.uNebFim.value = fim; this.fundo.material.uniforms.uEstudio.value = estudio; }
  orbita(alvo, az, el, dist, fov = 35) { const a = az * Math.PI / 180, e = el * Math.PI / 180, c = this.cam; c.fov = fov; c.position.set(alvo.x + dist * Math.sin(a) * Math.cos(e), alvo.y + dist * Math.sin(e), alvo.z + dist * Math.cos(a) * Math.cos(e)); c.lookAt(alvo); c.near = Math.max(.01, dist * .02); c.far = 400; c.updateProjectionMatrix(); c.updateMatrixWorld(); }
  desenhar(cena, t) {
    this.comum.uTempo.value = t; const c = this.cam; this.fundo.material.uniforms.uInv.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse);
    this.r.autoClear = false; this.r.clear(); this.r.render(this.fundoCena, c); this.r.clearDepth(); this.r.render(cena, c);
    const x = this.c; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.shadowBlur = 0; x.drawImage(this.r.domElement, 0, 0);
    const g = x.createRadialGradient(this.L / 2, this.A / 2, this.A * .45, this.L / 2, this.A / 2, this.L * .62); g.addColorStop(0, 'rgba(2,6,12,0)'); g.addColorStop(1, 'rgba(2,6,12,.42)'); x.fillStyle = g; x.fillRect(0, 0, this.L, this.A);
    if (this.textos) for (const [y0, y1, a] of [[.66, 1, .62], [.30, 0, .46]]) { const f = x.createLinearGradient(0, this.A * y0, 0, this.A * y1); f.addColorStop(0, 'rgba(3,9,16,0)'); f.addColorStop(1, `rgba(3,9,16,${a})`); x.fillStyle = f; x.fillRect(0, this.A * Math.min(y0, y1), this.L, this.A * Math.abs(y1 - y0)); }
    x.setTransform(this.k, 0, 0, this.k, 0, 0);
  }
  proj(v) { const p = v.clone().project(this.cam); return { x: (p.x * .5 + .5) * 1920, y: (-p.y * .5 + .5) * 1080, ok: p.z < 1 && Math.abs(p.x) < 1.15 && Math.abs(p.y) < 1.15 }; }
}

function malha(gx, gy) { // grade + saias nas quatro bordas
  const n = (gx + 1) * (gy + 1), per = 2 * (gx + 1) + 2 * (gy + 1), uv = new Float32Array((n + per * 2) * 2), sa = new Float32Array(n + per * 2), ix = []; let k = 0;
  for (let y = 0; y <= gy; y++) for (let x = 0; x <= gx; x++) { uv[2 * k] = x / gx; uv[2 * k + 1] = y / gy; k++; }
  for (let y = 0; y < gy; y++) for (let x = 0; x < gx; x++) { const a = y * (gx + 1) + x, b = a + 1, c = a + gx + 1, d = c + 1; ix.push(a, c, b, b, c, d); }
  const faixa = (m, f) => { const i0 = k; for (let i = 0; i <= m; i++) { const [u, v] = f(i / m); for (const s of [0, 1]) { uv[2 * k] = u; uv[2 * k + 1] = v; sa[k] = s; k++; } } for (let i = 0; i < m; i++) { const a = i0 + 2 * i; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3, a, a + 2, a + 1, a + 2, a + 3, a + 1); } };
  faixa(gx, s => [s, 1]); faixa(gx, s => [s, 0]); faixa(gy, s => [0, s]); faixa(gy, s => [1, s]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(uv.length / 2 * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('saia', new THREE.BufferAttribute(sa, 1)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1)); return g;
}
function texFloat(a, w, h) { const t = new THREE.DataTexture(a, w, h, THREE.RedFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
function reduz(a, w, h, W, H) { const o = new Float32Array(W * H), rx = w / W, ry = h / H; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const cx = x / (W - 1) * (w - 1), cy = y / (H - 1) * (h - 1); let s = 0, n = 0; for (let j = Math.max(0, Math.round(cy - ry / 2)); j <= Math.min(h - 1, Math.round(cy + ry / 2)); j++) for (let i = Math.max(0, Math.round(cx - rx / 2)); i <= Math.min(w - 1, Math.round(cx + rx / 2)); i++) { s += a[j * w + i]; n++; } o[y * W + x] = s / n; } return o; }
function texRuido(N = 512) { // R fbm grosso, G fbm fino, B crista, A branco suave; repete sem emenda
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; const out = new Uint8Array(N * N * 4);
  const fbm = (f0, oct, cr) => { const G = []; for (let o = 0; o < oct; o++) { const f = f0 << o; G.push([f, Float32Array.from({ length: f * f }, rnd)]); } const r = new Float32Array(N * N); let mi = 9, ma = -9;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0, a = 1; for (const [f, g] of G) { const X = x / N * f, Y = y / N * f, i = X | 0, j = Y | 0, u = X - i, w = Y - j, U = u * u * (3 - 2 * u), V = w * w * (3 - 2 * w), i1 = (i + 1) % f, j1 = (j + 1) % f; let q = (g[j * f + i] * (1 - U) + g[j * f + i1] * U) * (1 - V) + (g[j1 * f + i] * (1 - U) + g[j1 * f + i1] * U) * V; if (cr) q = 1 - Math.abs(2 * q - 1); v += q * a; a *= .55; } r[y * N + x] = v; mi = Math.min(mi, v); ma = Math.max(ma, v); } return r.map(v => (v - mi) / (ma - mi)); };
  [fbm(4, 7), fbm(16, 5), fbm(8, 6, true), fbm(64, 2)].forEach((c, q) => { for (let i = 0; i < N * N; i++) out[i * 4 + q] = c[i] * 255; });
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }
function texOnda(R, N = 512) { // RG inclinacao, B altura: poupa amostras no fragmento
  const d = R.image.data, o = new Uint8Array(N * N * 4), h = (x, y) => d[(((y + N) % N) * N + (x + N) % N) * 4 + 1]; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; o[i] = clamp(128 + (h(x + 1, y) - h(x - 1, y)) * 2.2, 0, 255); o[i + 1] = clamp(128 + (h(x, y + 1) - h(x, y - 1)) * 2.2, 0, 255); o[i + 2] = h(x, y); o[i + 3] = 255; }
  const t = new THREE.DataTexture(o, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }

const CABECA = /* glsl */`
uniform sampler2D tH,tLuz,tCor,tRu,tOn,tBac,tA,tB; uniform vec2 uTam,uSimEsc; uniform float uEsc,uBase,uSal,uSalmoura,uTemBac,uDet,uMix,uFluxo,uEspuma,uTampao,uSombra; uniform vec3 uNiv; uniform vec4 uGeo;
varying vec2 vUv; varying vec3 vP; varying float vSaia, vAlt;
float bacia(vec2 uv){ return uTemBac>.5 ? floor(texture2D(tBac,uv).r*4.25+.5) : 0.; }
float nivel(float b){ return b<.5?uNiv.x : b<1.5?uNiv.y : b<2.5?uNiv.z : b<3.5?-9000. : 0.; }
float latDe(float v){ return degrees(atan(sinh(uGeo.z+uGeo.w*v))); }
float fundoT(vec2 uv, float h){ if(uTampao<0.) return h; float lo=uGeo.x+uGeo.y*uv.x; if(abs(lo+5.75)>.6) return h; float la=latDe(uv.y); if(la<35.6||la>36.3) return h;
  return max(h, 25.-560.*pow((lo+5.75)/.24,2.)-700.*pow(uTampao,1.6)*exp(-pow((la-35.945)/(.025+.16*uTampao),2.))); }
`;
const VERT_SUP = /* glsl */`
uniform sampler2D tBac,tA,tB; uniform vec3 uNiv; uniform float uTemBac,uFluxo,uMix; uniform vec2 uSimEsc;
void main(){ vUv=uv; vSaia=saia; float h=tampao(texture2D(tHv,uv).r,uv), n; vAlt=h;
  if(uFluxo>.5){ vec4 m=mix(texture2D(tA,uv*uSimEsc),texture2D(tB,uv*uSimEsc),uMix); n = m.a>.1 ? mix(h, m.r, smoothstep(.1,18.,m.a)) : -9000.; }
  else { float b = uTemBac>.5 ? floor(texture2D(tBac,uv).r*4.25+.5) : 0.; n = b<.5?uNiv.x : b<1.5?uNiv.y : b<2.5?uNiv.z : b<3.5?-9000. : 0.; }
  vec3 p=vec3((uv.x-.5)*uTam.x, mix(max(h,n)*uEsc,uBase,saia), (uv.y-.5)*uTam.y); vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
const FRAG_SUP = /* glsl */`
void main(){
  float dist = distance(cameraPosition, vP); vec3 V = normalize(cameraPosition - vP);
  if(vSaia>.002){ float m = vP.y/uEsc; if(m>vAlt+2.){ gl_FragColor=vec4(saida(vec3(.012,.12,.21)*(.55+.45*smoothstep(-5000.,0.,m)),dist),1.); return; }
    float n = texture2D(tRu, vec2((vP.x+vP.z)*.05, m*.00006)).r, faixa = texture2D(tRu, vec2((vP.x+vP.z)*.012, m*.0011+n*.1)).g; vec3 c = mix(vec3(.17,.12,.085), vec3(.34,.25,.17), faixa); c *= mix(.35,1.,smoothstep(uBase/uEsc, 0., m)); gl_FragColor=vec4(saida(c,dist),1.); return; }
  float hb = texture2D(tH,vUv).r, h = fundoT(vUv,hb), b = bacia(vUv), nv, vel=0., prof=999.; vec2 dv=vec2(0.), q = vUv*vec2(uTam.x/uTam.y,1.);
  if(uFluxo>.5){ vec2 s=vUv*uSimEsc; vec4 m=mix(texture2D(tA,s),texture2D(tB,s),uMix); nv = m.a>.35 ? m.r : -9000.; vel=length(m.gb); prof=m.a; dv = vel>.01 ? m.gb/vel : vec2(0.); } else nv = nivel(b);
  float d = nv-h, fw = max(fwidth(h),.02), molh = nv<-8000. ? 0. : clamp(d/fw+.5,0.,1.); vec3 cT=vec3(0.), cA=vec3(0.); float opac = 0., kp = uFluxo>.5 ? max(smoothstep(.35,5.,prof), smoothstep(.35,1.6,prof)*smoothstep(5.,18.,vel)) : 1.;
  if(molh>0.) opac = mix(1.-exp(-d/34.),1.,.35)*kp;
  if(molh<1. || opac<.985){
    vec4 L = texture2D(tLuz, vUv); vec2 n0 = L.xy*2.-1.; float up = sqrt(max(.02,1.-dot(n0,n0))), incl = 1.-up;
    vec4 r1 = texture2D(tRu,q*9.), r2 = texture2D(tOn,q*41.+.3); float r3 = texture2D(tRu,q*2.3+.7).r;
    float alb0=0.; vec3 N = normalize(vec3(n0.x-(r2.r-.5)*.55*uDet, up, n0.y-(r2.g-.5)*.55*uDet));
    float perto = uTemBac>.5 ? 0. : smoothstep(26.,5.,dist), estr = 1.;
    if(perto>0.){ vec4 r4 = texture2D(tOn,q*127.+.17), r5 = texture2D(tRu,q*63.); float ig = smoothstep(.06,.4,incl); N = normalize(N-vec3((r4.r-.5)*(.9+1.3*ig)+(r5.r-.5)*.5,0.,(r4.g-.5)*(.9+1.3*ig)+(r5.g-.5)*.5)*perto);
      float ca = texture2D(tRu,vec2(q.x*2.+q.y*3., h*.0024+r1.r*.10)).g; estr = mix(1., .62+.76*ca+.30*(r5.b-.5), ig*perto)*mix(1.,.86+.28*r5.g,perto); }
    vec3 terra = lin(texture2D(tCor,vUv).rgb); terra = mix(vec3(dot(terra,vec3(.3,.55,.15))), terra, 1.12)*vec3(.66,.66,.60); terra = mix(terra, terra*vec3(.72,.66,.58), smoothstep(.12,.5,incl)*.7)*(.82+.36*r1.r); terra = mix(max(terra,vec3(.01)), vec3(.80,.84,.90), smoothstep(2300.,3100.,h+r1.g*500.)*.85);
    vec3 lama = mix(vec3(.25,.185,.12), vec3(.40,.315,.215), r3*.6+r1.r*.4); lama = mix(lama, vec3(.17,.13,.095), smoothstep(.1,.45,incl))*(.8+.4*r2.b);
    float ns = uFluxo>.5 ? uNiv.x : nivel(b), acima = h-ns, faixaSal = smoothstep(1000.,120., acima+(r3-.5)*900.+(r1.g-.5)*420.)*smoothstep(.62,.22,incl);
    float sal = uSal*clamp(faixaSal+.55*smoothstep(.55,.8,r1.b)*smoothstep(1900.,300.,acima),0.,1.)*step(-8000.,ns);
    if(uTampao>=0.) sal *= smoothstep(-5.85,-5.55,uGeo.x+uGeo.y*vUv.x);
    if(uTampao>=0.){ vec3 G=normalize(cross(dFdx(vP),dFdy(vP))); if(G.y<0.) G=-G; float kt=smoothstep(10.,60.,h-hb); N=normalize(mix(N,G,kt)); alb0=kt; }
    vec3 csal = mix(mix(vec3(.70,.67,.61), vec3(.90,.885,.86), r1.g), vec3(.80,.62,.53), smoothstep(.62,.9,r3)*.4);
    vec3 alb = mix(mix(lama, csal, sal), terra, smoothstep(-25.,12.,h))*estr; alb = mix(alb, vec3(.24,.185,.13)*(.75+.5*r1.g), alb0);
    float so = mix(mix(1.,L.a,uSombra), 1., step(0.,uTampao)*smoothstep(20.,120.,h-hb)), ao = L.b*L.b;
    cT = alb*(vec3(1.34,1.2,1.0)*2.35*max(dot(N,uSol),0.)*so + mix(vec3(.17,.15,.13), vec3(.30,.38,.50), N.y*.5+.5)*1.25*ao + .04*ao) + sal*pow(max(dot(N,normalize(uSol+V)),0.),40.)*.3*so;
  }
  if(molh>0.){
    float jato=smoothstep(9.,48.,vel), esp=0.;
    if(uFluxo>.5 && vel>5.){ float T=uTempo*.55, f1=fract(T), f2=fract(T+.5), w=abs(1.-2.*f1), l1=0., l2=0.; vec2 av=dv*min(vel,60.)*.00052;
      for(int i=-1;i<=1;i++){ vec2 o=dv*float(i)*.0032; l1+=texture2D(tRu,(q-av*f1+o)*13.).g; l2+=texture2D(tRu,(q-av*f2+o+.37)*13.).g; }
      float lic=mix(l1,l2,w)*.2+.4*mix(texture2D(tRu,(q-av*f1)*37.).a,texture2D(tRu,(q-av*f2+.37)*37.).a,w); esp=jato*smoothstep(.60-.17*jato,.80-.12*jato,lic+.03*jato); esp=max(esp, smoothstep(24.,2.,prof)*smoothstep(4.,16.,vel)*.85);
      if(uSombra<.5){ vec3 G=normalize(cross(dFdx(vP),dFdy(vP))); float fio=texture2D(tRu,vec2(dot(q,vec2(-dv.y,dv.x))*34., dot(q,dv)*5.-uTempo*.16)).g; esp=max(esp, smoothstep(.93,.62,abs(G.y))*smoothstep(3.,12.,vel)*smoothstep(.22,.62,fio)); } }
    float sm=uSalmoura*(uTemBac>.5?step(.5,b)*step(b,2.5):1.);
    vec3 raso=mix(vec3(.10,.46,.46),vec3(.42,.62,.56),sm), med=mix(vec3(.012,.15,.27),vec3(.08,.33,.35),sm), fun=mix(vec3(.003,.030,.082),vec3(.013,.115,.16),sm);
    vec3 c=mix(mix(raso,med,smoothstep(5.,260.,d)),fun,smoothstep(200.,2600.,d)); float t=uTempo*.012;
    vec4 o1=texture2D(tOn,q*26.+vec2(t,-t*.7)), o2=texture2D(tOn,q*71.-vec2(t*1.3,t*.4)+.5); vec2 g=(o1.rg-.5)+.6*(o2.rg-.5); float k=(.16+.75*jato)*smoothstep(90.,8.,dist);
    vec3 N=normalize(vec3(-g.x*k,1.,-g.y*k)); if(uFluxo>.5){ vec3 G=normalize(cross(dFdx(vP),dFdy(vP))); if(G.y<0.) G=-G; N=normalize(N+(G-vec3(0.,1.,0.))*1.1); }
    float ndl=max(dot(N,uSol),0.); c*=.5+1.35*ndl; c=mix(c,vec3(.10,.34,.40)*(.4+1.3*ndl),jato*.6);
    float fr=.02+.98*pow(1.-max(dot(N,V),0.),5.); c=mix(c,ceu(reflect(-V,N))*.8,fr*.5); c+=vec3(1.,.93,.8)*pow(max(dot(N,normalize(uSol+V)),0.),220.)*(uTemBac>.5?.22:.7)*(1.-jato);
    float praia=(1.-smoothstep(1.2,3.4,d/fw))*(.22+.6*uEspuma); esp=clamp(max(esp,praia*(.5+.6*o1.b)),0.,1.);
    cA=mix(c,vec3(.86,.91,.93)*(.55+1.15*ndl),esp*.94); opac=max(opac,esp*.95*kp);
  }
  gl_FragColor = vec4(saida(mix(cT,cA,opac*molh),dist),1.); }`;

// ---------- material simples para objetos ----------
export function matSolido(M, cor, op = {}) {
  return new THREE.ShaderMaterial({ uniforms: { ...M.comum, uCor: { value: new THREE.Vector3(...cor) }, uAlfa: { value: op.alfa ?? 1 }, tRu: { value: M.ruido }, uTipo: { value: op.tipo ?? 0 }, uK: { value: op.k ?? 1 }, uLis: { value: op.lis ?? 0 } }, transparent: (op.alfa ?? 1) < 1 || op.transp, side: op.dupla ? THREE.DoubleSide : THREE.FrontSide, depthWrite: op.escreve ?? true,
    vertexShader: `varying vec3 vP,vN,vL; void main(){ vL=position; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: GLSL + /* glsl */`uniform vec3 uCor; uniform float uAlfa,uTipo,uK,uLis; uniform sampler2D tRu; varying vec3 vP,vN,vL;
      void main(){ vec3 N=normalize(vN), V=normalize(cameraPosition-vP); if(!gl_FrontFacing) N=-N; float dist=distance(cameraPosition,vP); vec3 c=uCor; float al=uAlfa; vec3 A=abs(N); vec2 uv=A.y>.6?vP.xz:A.x>.6?vP.zy:vP.xy;
        float r=texture2D(tRu,uv*uK*.11).r*.5+texture2D(tRu,uv*uK*.7).g*.5; float esp=0.;
        if(uTipo<.5){ c*=.86+.28*r; }                                                         // solido
        else if(uTipo<1.5){ vec2 g=fract(uv*uK); float jan=step(.22,g.x)*step(g.x,.78)*step(.3,g.y)*step(g.y,.82)*step(A.y,.5); float ac=step(.72,texture2D(tRu,floor(uv*uK)*.137).a); c=mix(c,mix(vec3(.05,.08,.12),vec3(1.,.72,.38)*1.1,ac),jan*.9);} // predio
        else if(uTipo<2.5){ float l=texture2D(tRu,vec2(uv.x*uK*.05,uv.y*uK*.9+r*.12)).g; c=mix(vec3(.72,.69,.64),vec3(.98,.97,.95),l); if(uLis>0.){ float y=uv.y*uLis+(texture2D(tRu,uv*.012).r-.5)*1.6, b=abs(fract(y)-.5)*2., e=texture2D(tRu,vec2(floor(y)*.173,.4)).a; c*=mix(1.,.50+.30*e,smoothstep(.50,.66,b)); c*=.80+.40*texture2D(tRu,vec2(uv.x*.09,uv.y*.022)).b; } if(A.y>.6) c=mix(vec3(.84,.82,.78),vec3(.99),r); esp=.25; } // sal
        else { float a=texture2D(tRu,uv*uK*.23+uTempo*.03).g, b=texture2D(tRu,uv*uK*.31-uTempo*.021).g; N=normalize(N+(vec3(a,b,a)-.5)*.28); c*=.75+.5*a*b*2.; esp=.35; float fr=pow(1.-max(dot(N,V),0.),4.); c=mix(c,ceu(reflect(-V,N)),.05+.42*fr); al=mix(uAlfa,1.,fr*.7);} // agua
        float ndl=max(dot(N,uSol),0.); c=c*(vec3(1.32,1.2,1.02)*1.75*ndl+mix(vec3(.2,.17,.14),vec3(.34,.42,.54),N.y*.5+.5)); c+=esp*pow(max(dot(N,normalize(uSol+V)),0.),70.)*vec3(1.,.95,.85); gl_FragColor=vec4(saida(c,dist),al); }` });
}

// ---------- textos na tela ----------
export class Tela {
  constructor(M) { this.M = M; this.c = M.c; this.cache = new Map(); }
  tx(s, x, y, tam, { peso = 600, fam = 'BC', cor = '#F6F1E7', al = 1, alinha = 'left', esp = 0 } = {}) { if (al <= .003 || !this.M.textos || !s) return 0; const K = this.M.k, ch = [s, tam, peso, fam, cor, esp].join('|'); let o = this.cache.get(ch);
    if (!o) { const c = document.createElement('canvas'), x = c.getContext('2d'), f = `${peso} ${tam * K}px ${fam}`; x.font = f; x.letterSpacing = `${esp * K}px`; const w = x.measureText(s).width, m = Math.ceil(tam * K * .6); c.width = Math.ceil(w) + 2 * m; c.height = Math.ceil(tam * K * 1.4) + 2 * m; x.font = f; x.letterSpacing = `${esp * K}px`; x.fillStyle = cor; x.shadowColor = 'rgba(3,10,18,.75)'; x.shadowBlur = tam * .38 * K; const by = m + tam * K; x.fillText(s, m, by); x.fillText(s, m, by); o = { c, w: w / K, m: m / K, by: by / K }; if (this.cache.size > 400) this.cache.clear(); this.cache.set(ch, o); }
    const x0 = alinha === 'right' ? x - o.w : alinha === 'center' ? x - o.w / 2 : x, c = this.c; c.save(); c.globalAlpha = al; c.drawImage(o.c, x0 - o.m, y - o.by, o.c.width / K, o.c.height / K); c.restore(); return o.w; }
  lin(p, { cor = '#F6F1E7', esp = 2, al = 1, dash } = {}) { const c = this.c; if (al <= .003 || !this.M.textos) return; c.save(); c.globalAlpha = al; c.strokeStyle = cor; c.lineWidth = esp; c.lineCap = c.lineJoin = 'round'; if (dash) { c.setLineDash(dash[0]); c.lineDashOffset = dash[1]; } c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)); c.stroke(); c.restore(); }
  etiqueta(v, titulo, sub, al = 1, { alto = 70, lado = 0, tam = 34, cor = '#F6F1E7', placa } = {}) { const p = this.M.proj(v); if (!p.ok || al <= .003) return; const y = p.y - alto * suave(0, 1, al); this.lin([{ x: p.x, y: p.y }, { x: p.x + lado, y }], { al: al * .9, esp: 2 }); if (this.M.textos) { const c = this.c; c.save(); c.globalAlpha = al; c.fillStyle = cor; c.beginPath(); c.arc(p.x, p.y, 5, 0, 7); c.fill(); c.restore(); }
    const a = lado > 0 ? 'left' : lado < 0 ? 'right' : 'center', dx = lado > 0 ? 8 : lado < 0 ? -8 : 0; if (alto < 0) { this.tx(titulo, p.x + lado + dx, y + tam + 6, tam, { al, alinha: a, cor }); return; }
    if (placa && this.M.textos) { const c = this.c; c.save(); c.globalAlpha = al * .72; c.fillStyle = '#06121c'; c.beginPath(); c.roundRect(p.x + lado - placa / 2, y - tam * 2.35, placa, tam * 2.35, 8); c.fill(); c.restore(); } if (sub) { this.tx(titulo, p.x + lado + dx, y - 14 - tam * .92, tam, { al, alinha: a, cor }); this.tx(sub, p.x + lado + dx, y - 12, tam * .74, { al: al * .92, alinha: a, peso: 500, fam: 'B' }); } else this.tx(titulo, p.x + lado + dx, y - 12, tam, { al, alinha: a, cor }); }
  dado(x, y, valor, unidade, rotulo, al = 1, { cor = '#F6F1E7', tam = 92, alinha = 'left' } = {}) { this.tx(rotulo, x, y - tam * .92, 28, { al: al * .92, peso: 500, fam: 'B', alinha }); if (alinha === 'left') { const w = this.tx(valor, x, y, tam, { al, cor, peso: 700 }); this.tx(unidade, x + w + 14, y, tam * .42, { al, cor, peso: 600 }); } else { const c = this.c; c.font = `600 ${tam * .42}px BC`; const w = c.measureText(unidade).width; this.tx(unidade, x, y, tam * .42, { al, cor, alinha }); this.tx(valor, x - w - 14, y, tam, { al, cor, peso: 700, alinha }); } }
  seta(a, b, { cor = '#8FE3F2', esp = 9, al = 1, k = 1 } = {}) { const x = lerp(a.x, b.x, k), y = lerp(a.y, b.y, k), an = Math.atan2(b.y - a.y, b.x - a.x), t = esp * 2.6, c = this.c; if (al <= .003 || k < .02 || !this.M.textos) return; c.save(); c.globalAlpha = al; c.strokeStyle = c.fillStyle = cor; c.lineWidth = esp; c.lineCap = 'round'; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(x - Math.cos(an) * t * .8, y - Math.sin(an) * t * .8); c.stroke(); c.beginPath(); c.moveTo(x, y); c.lineTo(x - Math.cos(an - .5) * t * 1.25, y - Math.sin(an - .5) * t * 1.25); c.lineTo(x - Math.cos(an + .5) * t * 1.25, y - Math.sin(an + .5) * t * 1.25); c.closePath(); c.fill(); c.restore(); }
  nota(s, al = 1) { this.tx(s, 1860, 1042, 24, { al: al * .92, fam: 'B', peso: 500, alinha: 'right' }); }
}
export function trilha(ch, t) { // camera por quadros-chave, suave (Hermite)
  const n = ch.length; if (t <= ch[0].t) return ch[0]; if (t >= ch[n - 1].t) return ch[n - 1]; let i = 0; while (t > ch[i + 1].t) i++; const a = ch[i], b = ch[i + 1], p = ch[i - 1], q = ch[i + 2], T = b.t - a.t, k = (t - a.t) / T, o = {};
  for (const c in a) { const m0 = p ? (b[c] - p[c]) / (b.t - p.t) * T : 0, m1 = q ? (q[c] - a[c]) / (q.t - a.t) * T : 0, k2 = k * k, k3 = k2 * k; o[c] = (2 * k3 - 3 * k2 + 1) * a[c] + (k3 - 2 * k2 + k) * m0 + (-2 * k3 + 3 * k2) * b[c] + (k3 - k2) * m1; } return o; }

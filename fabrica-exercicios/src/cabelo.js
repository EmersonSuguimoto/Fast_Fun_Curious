// Cabelo por camadas: a pele do couro cabeludo é repetida em cascas e cada fio "sobrevive" até a sua altura.
import * as THREE from 'three';
import { elipsoide } from './sdf.js';
import { GLSL_COURO, GLSL_RELEVO, GLSL_RUIDO } from './pele.js';

/** Estilos: nº de cascas e comprimento dos fios (m) em cada ponto do couro cabeludo. */
const suave = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const ESTILOS = {
  homem: { cascas: 18, fio: (x, y, z) => 0.0035 + 0.0215 * suave(1.715, 1.775, y - 0.10 * Math.max(0, -z)), penteado: [0, 0.35, 0.85] },
  mulher: { cascas: 7, fio: () => 0.0085, penteado: null },
};
/** Coque alto: fica acima do topo da cabeça para não encostar no banco. */
export const COQUE = [0, 1.806, -0.050];
export const primsCoque = () => [
  elipsoide(COQUE, [0.036, 0.030, 0.034], { k: 0 }),
  elipsoide([0, COQUE[1] - 0.020, COQUE[2] + 0.004], [0.026, 0.016, 0.024], { k: 0.010 }),
];

/** Cascas a partir da malha do corpo já subdividida. Devolve posições, normais, altura relativa e repouso. */
export function cascas(modelo, { pos, nor, rep, tri }) {
  const { cascas: N, fio, penteado } = ESTILOS[modelo], usar = new Map(), t0 = [];
  const couro = (i) => rep[i * 3 + 1] > 1.575 && (rep[i * 3 + 1] > 1.72 || rep[i * 3 + 2] < 0.075);
  for (let i = 0; i < tri.length; i += 3) if (couro(tri[i]) && couro(tri[i + 1]) && couro(tri[i + 2])) for (let k = 0; k < 3; k++) { const v = tri[i + k]; if (!usar.has(v)) usar.set(v, usar.size); t0.push(usar.get(v)); }
  const nv = usar.size, P = new Float32Array(nv * N * 3), Q = new Float32Array(P.length), R = new Float32Array(P.length), H = new Float32Array(nv * N), T = new Uint32Array(t0.length * N);
  for (let c = 0; c < N; c++) {
    const h = (c + 0.3) / N;
    for (const [v, i] of usar) {
      const o = (c * nv + i) * 3, L = fio(rep[v * 3], rep[v * 3 + 1], rep[v * 3 + 2]);
      for (let k = 0; k < 3; k++) { // o fio tomba para o lado do penteado conforme cresce
        P[o + k] = pos[v * 3 + k] + L * (nor[v * 3 + k] * h * (penteado ? 1 - 0.25 * h : 1) + (penteado ? penteado[k] * h * h * 0.45 : 0)) + nor[v * 3 + k] * 0.0006;
        Q[o + k] = nor[v * 3 + k]; R[o + k] = rep[v * 3 + k];
      }
      H[c * nv + i] = h;
    }
    t0.forEach((v, k) => { T[c * t0.length + k] = v + c * nv; });
  }
  return { P, Q, R, H, T };
}

export function materialCabelo(uni, modelo, coque = false) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, side: coque ? THREE.FrontSide : THREE.DoubleSide, alphaToCoverage: !coque });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aRep; attribute float aCasca; varying vec3 vRep; varying float vH;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRep = aRep; vH = aCasca;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec3 uCabelo; uniform float uHomem; varying vec3 vRep; varying float vH; float gMecha;
      ${GLSL_RUIDO}${GLSL_COURO}${GLSL_RELEVO}
      // coordenadas dos fios: atravessado (x) e ao longo (y)
      vec2 fios(vec3 p){
        ${coque ? `vec3 q = p - vec3(${COQUE.join(', ')}); float a = atan(q.x, q.z); return vec2((q.y * 1.2 + a * 0.010) * 1.0, a * 0.03);`
    : modelo === 'mulher' ? `vec3 e = normalize(vec3(0.0, 0.86, -0.51)), q = p - vec3(${COQUE.join(', ')}); vec3 u = vec3(1.0, 0.0, 0.0), w = cross(e, u);
        return vec2(atan(dot(q, u), dot(q, w)) * 0.085, length(q));`
      : 'return vec2(p.x + 0.004 * sin(p.z * 60.0), p.z + p.y * 0.6);'}
      }`)
      .replace('#include <color_fragment>', `
        vec2 f = fios(vRep);
        float px = fwidth(f.x), nit = 1.0 - smoothstep(0.35, 1.1, px * 1500.0), nitM = 1.0 - smoothstep(0.5, 1.6, px * 400.0); // some o detalhe menor que um pixel
        float mecha = mix(0.5, ruido(vec3(f.x * ${modelo === 'mulher' ? '420.0' : '330.0'}, f.y * ${modelo === 'mulher' ? '14.0' : '60.0'}, 2.0)), nitM), fino = mix(0.5, ruido(vec3(f.x * 1500.0, f.y * ${modelo === 'mulher' ? '40.0' : '220.0'}, 7.0)), nit);
        ${coque ? '' : `
        float borda = couroSD(vRep) + (ruido(vRep * 260.0) - 0.5) * 0.007 + (ruido(vRep * 900.0) - 0.5) * 0.006;
        float alt = (0.40 * mecha + 0.60 * fino) * 0.95 + 0.12;
        alt *= smoothstep(-0.001, ${modelo === 'mulher' ? '0.012' : '0.018'}, borda);
        float sobra = min(borda * 30.0, max(alt, ${modelo === 'mulher' ? '0.72 * smoothstep(0.002, 0.020, borda)' : '0.32 * smoothstep(0.0, 0.010, borda)'}) - vH), aa = fwidth(sobra) + 1e-5; diffuseColor.a = smoothstep(-aa, aa, sobra); if (diffuseColor.a < 0.05) discard;`}
        gMecha = mecha * 0.7 + fino * 0.3;
        diffuseColor.rgb = uCabelo * mix(0.55, ${modelo === 'mulher' ? '2.1' : '1.9'}, ${coque ? '1.0' : 'smoothstep(0.0, 1.0, vH)'} * (0.35 + 0.65 * gMecha));`)
      .replace('#include <normal_fragment_maps>', `normal = relevo(-vViewPosition, normal, gMecha * ${modelo === 'mulher' ? '0.0012' : '0.0008'}, vec2(0.0));`);
  };
  return mat;
}

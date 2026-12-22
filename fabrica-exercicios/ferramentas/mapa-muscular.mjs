// Transforma as linhas de src/musculos.js em textura: para cada ponto da pele, qual músculo está embaixo,
// relevo, tendão e direção das fibras.
import path from 'node:path';
import { IDS, PORCOES } from '../src/musculos.js';
import { normais, triangular } from '../src/malha.js';
import { gravarPNG } from './pacote.mjs';

const lim = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const suave = (a, b, v) => { const t = lim((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const LARG = 2048, ALT = 3072;

/** Encosta os pontos na superfície e transforma cada linha em curva suave amostrada. */
function preparar(pos, N) {
  const n = pos.length / 3;
  const encostar = ([x, y, z]) => {
    let m = 9, b = 0;
    for (let i = 0; i < n; i++) {
      if (pos[i * 3] < -0.002) continue;
      const dx = pos[i * 3] - x, dy = pos[i * 3 + 1] - y, dz = pos[i * 3 + 2] - z, dn = dx * N[i * 3] + dy * N[i * 3 + 1] + dz * N[i * 3 + 2];
      const d = dx * dx + dy * dy + dz * dz - 0.75 * dn * dn; if (d < m) { m = d; b = i; }
    }
    const dn = (pos[b * 3] - x) * N[b * 3] + (pos[b * 3 + 1] - y) * N[b * 3 + 1] + (pos[b * 3 + 2] - z) * N[b * 3 + 2];
    return [x + N[b * 3] * dn, y + N[b * 3 + 1] * dn, z + N[b * 3 + 2] * dn].map((v, k) => v - N[b * 3 + k] * 0.004);
  };
  return PORCOES.map(([musculo, linha, op]) => {
    const p = linha.map((q) => [...encostar(q), q[3]]), c = [];
    for (let i = 0; i < p.length - 1; i++) { // Catmull-Rom
      const a = p[Math.max(0, i - 1)], b = p[i], e = p[i + 1], f = p[Math.min(p.length - 1, i + 2)];
      for (let k = 0; k < 8; k++) { const t = k / 8, t2 = t * t, t3 = t2 * t; c.push([0, 1, 2, 3].map((j) => (j === 3 ? b[3] + (e[3] - b[3]) * (t2 * (3 - 2 * t)) : 0.5 * (2 * b[j] + (e[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * e[j] - f[j]) * t2 + (3 * b[j] - a[j] - 3 * e[j] + f[j]) * t3)))); }
    }
    c.push(p.at(-1));
    const s = [0]; for (let i = 1; i < c.length; i++) s.push(s[i - 1] + Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1], c[i][2] - c[i - 1][2]));
    const wMax = Math.max(...c.map((q) => q[3])), lo = [0, 1, 2].map((k) => Math.min(...c.map((q) => q[k])) - 0.09), hi = [0, 1, 2].map((k) => Math.max(...c.map((q) => q[k])) + 0.09);
    return { musculo, id: IDS.indexOf(musculo) + 1, // fáscia = 0
      c, s, comp: s.at(-1), wMax, lo, hi, tendao: op?.tendao, fundo: !!op?.fundo };
  });
}

const EXPANDE = 0.021; // cada músculo cresce até isto além da largura desenhada, ou até encontrar o vizinho
const R = { rho: 0, t: 0, w: 0, lat: 0 };
/** Posição relativa a uma porção: distância lateral, avanço da origem à inserção e largura ali. */
function medir(h, x, y, z, nx, ny, nz) {
  let m = Infinity;
  for (let i = 0; i < h.c.length - 1; i++) {
    const a = h.c[i], b = h.c[i + 1], ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], l2 = ex * ex + ey * ey + ez * ez;
    const k = lim(((x - a[0]) * ex + (y - a[1]) * ey + (z - a[2]) * ez) / l2), dx = x - a[0] - ex * k, dy = y - a[1] - ey * k, dz = z - a[2] - ez * k;
    const dn = dx * nx + dy * ny + dz * nz, r2 = dx * dx + dy * dy + dz * dz - 0.75 * dn * dn, w = a[3] + (b[3] - a[3]) * k, q = r2 / (w * w);
    if (q < m) {
      m = q; R.rho = Math.sqrt(r2); R.w = w; R.t = (h.s[i] + (h.s[i + 1] - h.s[i]) * k) / h.comp;
      const cx = ey * nz - ez * ny, cy = ez * nx - ex * nz, cz = ex * ny - ey * nx; // lado, com sinal
      R.lat = Math.sign(cx * dx + cy * dy + cz * dz) * R.rho;
    }
  }
  return R;
}
const fora = (h, x, y, z) => x < h.lo[0] || y < h.lo[1] || z < h.lo[2] || x > h.hi[0] || y > h.hi[1] || z > h.hi[2];

/** Amostra completa num ponto da superfície. */
function amostrar(P, x, y, z, nx, ny, nz, S) {
  let u1 = 9, h1 = null, w1 = 1, t1 = 0, l1 = 0, outros = [];
  let uf = 9, hf = null, lf = 0;
  for (const h of P) {
    if (fora(h, x, y, z)) continue;
    medir(h, x, y, z, nx, ny, nz); const u = R.rho / R.w;
    if (h.fundo) { if (u < uf) { uf = u; hf = h; lf = R.lat / R.w * h.wMax; } continue; }
    if (u < 4) outros.push([h, u, R.w]);
    if (u < u1) { u1 = u; h1 = h; w1 = R.w; t1 = R.t; l1 = R.lat / R.w * h.wMax; }
  }
  S.id = 0; S.alt = 0.30; S.tendao = 1; S.lat = 0; S.idFundo = 0; S.latFundo = 0;
  if (hf && uf < 1.05) { S.idFundo = hf.id; S.latFundo = lf; }
  const sobra = h1 ? EXPANDE - (u1 - 1) * w1 : -1; // quanto ainda falta para o limite livre
  if (sobra <= 0 || !h1.id) return S;
  // distância (m) até a divisa mais próxima; divisas dentro do mesmo músculo são rasas
  let div = Math.min(sobra, 0.02), rasa = 0.02;
  for (const [h, u, w] of outros) if (h !== h1) { const dd = (u - u1) / (1 / w1 + 1 / w); if (h.id === h1.id) rasa = Math.min(rasa, dd); else div = Math.min(div, dd); }
  S.id = h1.id;
  const domo = suave(0, 0.0095, div), interno = 0.72 + 0.28 * suave(0, 0.0075, rasa);
  const [ta, tb] = h1.tendao, franja = 0.018 * Math.sin(l1 * 1900) + 0.012 * Math.sin(l1 * 3700 + 1);
  S.tendao = Math.max(1 - suave(ta * 0.45, ta * 1.25 + 0.012, t1 + franja * (ta / 0.1)), suave(1 - tb * 1.2 - 0.01, 1 - tb * 0.45, t1 + franja));
  S.alt = 0.30 + 0.70 * domo * interno * (0.80 + 0.20 * Math.sqrt(Math.max(0, 1 - (u1 / 2) ** 2))) * (1 - 0.30 * S.tendao);
  S.lat = l1;
  return S;
}

/** Peso suave de cada músculo por vértice (para enquadrar, contrair e abrir a "janela" na pele). */
export function pesosPorVertice(pos, P) {
  const n = pos.length / 3, r = IDS.map(() => new Float32Array(n));
  for (let i = 0; i < n; i++) {
    const x = Math.abs(pos[i * 3]), y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    for (const h of P) {
      if (!h.id || fora(h, x, y, z)) continue;
      // normal aproximada: do centro da linha para o ponto
      medir(h, x, y, z, 0, 0, 0); const p = 1 - suave(0.002, 0.034, Math.max(0, R.rho - 0.012) - R.w - EXPANDE * 0.5);
      const w = r[h.id - 1]; w[i] = Math.max(w[i], p);
    }
  }
  return r;
}

export function assarMapa({ pos, faces, uv, usar, destino }) {
  const N = normais(pos, triangular(faces)), porcoes = preparar(pos, N), nf = faces.length / 4;
  const mapa = new Uint8Array(LARG * ALT * 3), ids = new Uint8Array(LARG * ALT * 3), cheio = new Uint8Array(LARG * ALT);
  const S = {}, b8 = (v) => Math.round(lim(v) * 255);
  const pinta = (o, s) => { mapa[o] = b8(s.alt); mapa[o + 1] = b8(s.tendao); mapa[o + 2] = b8(s.lat / 0.128 + 0.5); ids[o] = s.id; ids[o + 1] = s.idFundo; ids[o + 2] = b8(s.latFundo / 0.128 + 0.5); };
  const vert = (k, c) => ({ i: faces[k * 4 + c], u: uv[(k * 4 + c) * 2] * LARG, v: (1 - uv[(k * 4 + c) * 2 + 1]) * ALT });
  for (let f = 0; f < nf; f++) {
    if (uv[f * 8] < 0 || !usar(f)) continue; // só o lado esquerdo
    const q = [0, 1, 2, 3].map((c) => vert(f, c));
    for (const [a, b, c] of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) {
      const det = (b.v - c.v) * (a.u - c.u) + (c.u - b.u) * (a.v - c.v); if (Math.abs(det) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(Math.min(a.u, b.u, c.u))), x1 = Math.min(LARG - 1, Math.ceil(Math.max(a.u, b.u, c.u))), y0 = Math.max(0, Math.floor(Math.min(a.v, b.v, c.v))), y1 = Math.min(ALT - 1, Math.ceil(Math.max(a.v, b.v, c.v)));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5, l0 = ((b.v - c.v) * (px - c.u) + (c.u - b.u) * (py - c.v)) / det, l1 = ((c.v - a.v) * (px - c.u) + (a.u - c.u) * (py - c.v)) / det, l2 = 1 - l0 - l1;
        if (l0 < -0.02 || l1 < -0.02 || l2 < -0.02) continue;
        const o = y * LARG + x; if (cheio[o]) continue; cheio[o] = 1;
        const g = (V, k) => V[a.i * 3 + k] * l0 + V[b.i * 3 + k] * l1 + V[c.i * 3 + k] * l2;
        let nx = g(N, 0), ny = g(N, 1), nz = g(N, 2); const nl = Math.hypot(nx, ny, nz);
        pinta(o * 3, amostrar(porcoes, g(pos, 0), g(pos, 1), g(pos, 2), nx / nl, ny / nl, nz / nl, S));
      }
    }
  }
  // margem larga em volta das ilhas, para as versões reduzidas da textura não puxarem o fundo preto
  let frente = []; for (let o = 0; o < cheio.length; o++) if (cheio[o]) frente.push(o);
  for (let it = 0; it < 64 && frente.length; it++) {
    const prox = [];
    for (const v of frente) {
      const x = v % LARG;
      for (const o of [x > 0 ? v - 1 : -1, x < LARG - 1 ? v + 1 : -1, v - LARG, v + LARG]) {
        if (o < 0 || o >= cheio.length || cheio[o]) continue;
        cheio[o] = 1; prox.push(o); for (let k = 0; k < 3; k++) { mapa[o * 3 + k] = mapa[v * 3 + k]; ids[o * 3 + k] = ids[v * 3 + k]; }
      }
    }
    frente = prox;
  }
  gravarPNG(path.join(destino, 'musculos.png'), LARG, ALT, mapa); gravarPNG(path.join(destino, 'musculos-id.png'), LARG, ALT, ids);
  // relevo por vértice (malha subdividida), para dar volume de verdade à pele
  const naIlha = new Uint8Array(pos.length / 3); for (let k = 0; k < faces.length; k++) if (uv[k * 2] >= 0) naIlha[faces[k]] = 1;
  const alturas = new Uint8Array(pos.length / 3);
  for (let i = 0; i < alturas.length; i++) if (naIlha[i]) {
    const s = pos[i * 3] < 0 ? -1 : 1; alturas[i] = b8(amostrar(porcoes, pos[i * 3] * s, pos[i * 3 + 1], pos[i * 3 + 2], N[i * 3] * s, N[i * 3 + 1], N[i * 3 + 2], S).alt);
  }
  console.log(`✓ mapa muscular ${LARG}x${ALT}, ${porcoes.length} porções, ${IDS.length} músculos`);
  return { porcoes, alturas };
}

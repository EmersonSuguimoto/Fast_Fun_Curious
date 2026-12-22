#!/usr/bin/env node
// Prepara os corpos usados pela fábrica a partir dos dados abertos (CC0) do MakeHuman.
// Só é preciso rodar de novo para mudar porte ou proporção: os arquivos prontos já estão em modelos/.
//   git clone --depth 1 https://github.com/makehumancommunity/makehuman ../makehuman
//   node ferramentas/gerar-corpos.mjs ../makehuman
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { MakeHuman } from './makehuman.mjs';
import { L_ANTE, MODELOS, PEGADA, RAIO_BARRA, articulacoes } from '../src/corpo.js';
import { normais, planejarSubdivisao, subdividir, triangular } from '../src/malha.js';
import { gravarPacote } from './pacote.mjs';
import { assarMapa, pesosPorVertice } from './mapa-muscular.mjs';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const V = (a) => new Vector3(...a);
const lim = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const suave = (a, b, v) => { const t = lim((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Quaternion com Y = d e Z ≈ f. */
function base(d, f) {
  const y = d.clone().normalize(), z = f.clone().addScaledVector(y, -f.dot(y)).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z));
}
function linear(tab, y) { // interpola/extrapola [[de, para], ...]
  let i = 1; while (i < tab.length - 1 && y > tab[i][0]) i++;
  const [a, va] = tab[i - 1], [b, vb] = tab[i]; return va + (vb - va) * (y - a) / (b - a);
}

/** Leva os vértices da pose do MakeHuman para a pose de repouso da fábrica (braços a 65°, palmas à frente, pernas retas). */
function ajustar(mh, v, J) {
  const n = v.length / 3, corpo = new Set(mh.grupos.body.flatMap((f) => f.v));
  let y0 = 1e9, y1 = -1e9; for (const i of corpo) { y0 = Math.min(y0, v[i * 3 + 1]); y1 = Math.max(y1, v[i * 3 + 1]); }
  const e = 1.80 / (y1 - y0), p = new Float64Array(v.length);
  for (let i = 0; i < n; i++) { p[i * 3] = v[i * 3] * e; p[i * 3 + 1] = (v[i * 3 + 1] - y0) * e; p[i * 3 + 2] = v[i * 3 + 2] * e; }
  const junta = (nome) => V(mh.junta(p, nome));

  // --- segmentos por vértice, a partir dos pesos originais
  const SEG = { neck: 'pescoco', head: 'cabeca', upperarm: 'braco', shoulder: 'meio', lowerarm: 'ante', wrist: 'mao', metacarpal: 'mao', finger: 'mao', upperleg: 'coxa', lowerleg: 'perna', foot: 'pe', toe: 'pe', clavicle: 'tronco', breast: 'tronco', spine: 'tronco', root: 'tronco', pelvis: 'tronco' };
  const pes = Array.from({ length: n }, () => ({}));
  for (const [osso, lista] of Object.entries(mh.pesos())) {
    const nome = osso.replace(/\.(L|R)$/, ''), lado = osso.endsWith('.R') ? 'D' : 'E';
    const seg = SEG[Object.keys(SEG).find((k) => nome.startsWith(k))] ?? 'cabeca';
    const soma = (s, i, w) => { const k = ['tronco', 'pescoco', 'cabeca'].includes(s) ? s : s + lado; pes[i][k] = (pes[i][k] ?? 0) + w; };
    for (const [i, w] of lista) { if (seg === 'meio') { soma('tronco', i, w / 2); soma('braco', i, w / 2); } else soma(seg, i, w); }
  }

  // --- transformação de cada segmento
  const ombro = junta('l-shoulder'), quadril = junta('l-upper-leg'), pesc = junta('neck'), topo = 1.80;
  const DZ = -0.018;
  const alturas = [[0, quadril.y - 0 + 0], [quadril.y, J.quadril[1]], [ombro.y, J.ombro[1]], [pesc.y, 1.548], [topo, topo]];
  alturas[0] = [quadril.y - 0.3, J.quadril[1] - 0.3];
  const fx = [[0.8, J.quadril[0] / quadril.x], [quadril.y, 1], [ombro.y - 0.25, 1], [ombro.y, J.ombro[0] / ombro.x], [topo, 1]];
  const T = {
    tronco: (q) => q.set(q.x * linear(fx, q.y), linear(alturas, q.y), q.z + DZ),
    pescoco: (q) => q.set(q.x, linear(alturas, q.y), q.z + DZ),
    cabeca: (q) => q.set(q.x, linear(alturas, q.y), q.z + DZ),
  };
  const jm = ['l-shoulder', 'l-elbow', 'l-hand', 'l-finger-3-1', 'l-upper-leg', 'l-knee', 'l-ankle'].map(junta);
  const dirBraco = V(J.dirBraco), Z = new Vector3(0, 0, 1);
  // orientação da mão original: dedos (Y), palma (Z) e lado oposto ao polegar (X)
  const eixoMao = jm[3].clone().sub(jm[2]).normalize();
  const transv = junta('l-finger-5-1').sub(junta('l-finger-2-1')); // indicador → mínimo
  const palma = new Vector3().crossVectors(transv, eixoMao).normalize();
  const qMaoOrig = base(eixoMao, palma), qBracoNovo = base(dirBraco, Z);
  const segm = (a, b, na, nb, qNovo, frente) => { // escala só no comprimento do osso
    const d = b.clone().sub(a), q0 = base(d, frente), k = na.distanceTo(nb) / d.length();
    const inv = q0.clone().invert();
    return (q) => { q.sub(a).applyQuaternion(inv); q.y *= k; return q.applyQuaternion(qNovo).add(na); };
  };
  const nj = [J.ombro, J.cotovelo, J.punho].map(V), nl = [J.quadril, J.joelho, J.tornozelo].map(V);
  // frente do braço: plano do cotovelo levemente dobrado do modelo original
  const d1 = jm[1].clone().sub(jm[0]).normalize(), d2 = jm[2].clone().sub(jm[1]).normalize();
  const flexao = d2.clone().addScaledVector(d1, -d2.dot(d1)).normalize();
  T.bracoE = segm(jm[0], jm[1], nj[0], nj[1], qBracoNovo, flexao);
  // antebraço: além de alinhar, desfaz aos poucos a rotação da mão (palma passa a olhar para a frente)
  const anteReto = base(d2, flexao), inv2 = anteReto.clone().invert(), k2 = L_ANTE / jm[1].distanceTo(jm[2]);
  const palmaLocal = palma.clone().applyQuaternion(inv2), giro = Math.atan2(palmaLocal.x, palmaLocal.z);
  T.anteE = (q) => {
    q.sub(jm[1]).applyQuaternion(inv2); q.y *= k2;
    const a = -giro * suave(0.05, 1.0, q.y / L_ANTE), c = Math.cos(a), s = Math.sin(a), x = q.x, z = q.z;
    q.x = x * c + z * s; q.z = -x * s + z * c;
    return q.applyQuaternion(qBracoNovo).add(nj[1]);
  };
  const invMao = qMaoOrig.clone().invert();
  T.maoE = (q) => q.sub(jm[2]).applyQuaternion(invMao).applyQuaternion(qBracoNovo).add(nj[2]);
  const reto = (a, b) => base(b.clone().sub(a), Z);
  T.coxaE = segm(jm[4], jm[5], nl[0], nl[1], reto(nl[0], nl[1]), Z);
  T.pernaE = segm(jm[5], jm[6], nl[1], nl[2], reto(nl[1], nl[2]), Z);
  const pePonta = junta('l-foot-1').sub(jm[6]).setY(0), qPe = base(new Vector3(0, 1, 0), pePonta).invert();
  T.peE = (q) => q.sub(jm[6]).applyQuaternion(qPe).add(nl[2]);
  for (const s of ['braco', 'ante', 'mao', 'coxa', 'perna', 'pe']) T[s + 'D'] = (q) => { q.x = -q.x; T[s + 'E'](q); q.x = -q.x; return q; };

  const r = new Float64Array(v.length), q = new Vector3();
  for (let i = 0; i < n; i++) {
    let t = 0; const o = pes[i]; for (const s in o) t += o[s];
    if (!t) { o.tronco = t = 1; }
    for (const s in o) { q.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); T[s](q); const w = o[s] / t; r[i * 3] += q.x * w; r[i * 3 + 1] += q.y * w; r[i * 3 + 2] += q.z * w; }
  }
  return { r, pes, dedo: (nome) => T.maoE(junta(nome)), olho: (nome) => T.cabeca(junta(nome)) };
}

function formas(modelo) {
  const s = modelo === 'homem' ? 'male' : 'female', a = {}, F = MODELOS[modelo].formas;
  for (const r of ['african', 'asian', 'caucasian']) a[`macrodetails/${r}-${s}-young`] = 1 / 3;
  const M = F.musculo; // 0..1 entre a forma média e a musculosa
  a[`macrodetails/universal-${s}-young-maxmuscle-averageweight`] = M;
  a[`macrodetails/universal-${s}-young-averagemuscle-averageweight`] = 1 - M;
  a[`macrodetails/proportions/${s}-young-maxmuscle-averageweight-idealproportions`] = M * F.ideal;
  a[`macrodetails/proportions/${s}-young-averagemuscle-averageweight-idealproportions`] = (1 - M) * F.ideal;
  for (const [k, w] of Object.entries(F.extras)) { // LADO vale para os dois membros
    if (k.startsWith('LADO/')) for (const l of ['l', 'r']) a[`armslegs/${l}-${k.slice(5)}`] = w; else a[k] = w;
  }
  return a;
}

// ---------------------------------------------------------------- mãos
/** Fecha a mão em volta da barra (ou estica, para apoiar no chão). Devolve só os vértices que mudam. */
function posarMao(mh, r, J, dedo, fechada) {
  const punho = V(J.punho), qM = base(V(J.dirBraco), new Vector3(0, 0, 1)), inv = qM.clone().invert();
  const local = (p) => p.sub(punho).applyQuaternion(inv);
  const X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1), ossos = {};
  const barra = [PEGADA[1], PEGADA[2]], afast = RAIO_BARRA + 0.0085; // eixo da falange até o centro da barra
  for (let f = 2; f <= 5; f++) {
    const j = [1, 2, 3, 4].map((k) => local(dedo(`l-finger-${f}-${k}`)));
    // alinha o dedo com a mão e dobra cada falange até encostar na barra
    const d0 = j[1].clone().sub(j[0]).normalize();
    const giroZ = fechada ? Math.atan2(d0.x, d0.y) * 0.92 : Math.atan2(d0.x, d0.y) * 0.25;
    let q = new Quaternion().setFromAxisAngle(Z, giroZ), p = j[0].clone();
    for (let k = 0; k < 3; k++) {
      const v = j[k + 1].clone().sub(j[k]), comp = v.length(), atual = v.clone().applyQuaternion(q);
      let ang = Math.atan2(atual.z, atual.y), alvo;
      if (fechada) {
        const cy = barra[0] - p.y, cz = barra[1] - p.z, D = Math.hypot(cy, cz);
        alvo = Math.atan2(cz, cy) - Math.asin(lim(afast / D, 0, 0.999)); // tangente ao círculo da barra
        if (alvo < ang - 0.3) alvo += 2 * Math.PI;
        const maxD = [1.45, 1.75, 0.95][k]; alvo = Math.min(alvo, ang + maxD);
      } else alvo = [-0.02, 0.06, 0.10][k];
      q = new Quaternion().setFromAxisAngle(X, alvo - ang).multiply(q);
      ossos[`finger${f}-${k + 1}.L`] = { de: j[k], para: p.clone(), q: q.clone() };
      p = p.clone().add(v.clone().applyQuaternion(q));
      if (!comp) break;
    }
  }
  // polegar: dobra por aproximações sucessivas até o ponto de fechamento
  const j = [1, 2, 3, 4].map((k) => local(dedo(`l-finger-1-${k}`))), pts = j.map((x) => x.clone()), rot = [0, 1, 2].map(() => new Quaternion());
  const alvo = fechada ? new Vector3(-0.004, barra[0] - 0.004, barra[1] + 0.034) : j[3].clone().add(new Vector3(0.006, 0.006, -0.004));
  const passo = [0.16, 0.30, 0.42];
  for (let it = 0; it < 60; it++) for (let k = 2; k >= 0; k--) {
    const a = pts[3].clone().sub(pts[k]).normalize(), b = alvo.clone().sub(pts[k]).normalize();
    const dq = new Quaternion().slerp(new Quaternion().setFromUnitVectors(a, b), passo[k] * 0.5);
    for (let m = k; m < 3; m++) rot[m].premultiply(dq);
    for (let m = k + 1; m < 4; m++) pts[m].sub(pts[k]).applyQuaternion(dq).add(pts[k]);
  }
  for (let k = 0; k < 3; k++) ossos[`finger1-${k + 1}.L`] = { de: j[k], para: pts[k], q: rot[k] };

  const pesos = mh.pesos(), soma = new Map(), total = new Map();
  for (const [osso, lista] of Object.entries(pesos)) if (/^(finger|metacarpal|wrist)/.test(osso)) {
    const lado = osso.endsWith('.R') ? -1 : 1, t = ossos[osso.replace(/\.R$/, '.L')];
    for (const [i, w] of lista) {
      const p = local(new Vector3(r[i * 3] * lado, r[i * 3 + 1], r[i * 3 + 2]));
      if (t) p.sub(t.de).applyQuaternion(t.q).add(t.para);
      p.applyQuaternion(qM).add(punho); p.x *= lado;
      const s = soma.get(i) ?? new Vector3(); soma.set(i, s.addScaledVector(p, w)); total.set(i, (total.get(i) ?? 0) + w);
    }
  }
  const ids = [], pos = [];
  for (const [i, s] of soma) { // onde a mão divide peso com o antebraço, o resto do peso fica parado
    const w = Math.min(1, total.get(i)), p = [0, 1, 2].map((k) => s.getComponent(k) / total.get(i) * w + r[i * 3 + k] * (1 - w));
    ids.push(i); pos.push(...p);
  }
  return { ids, pos };
}

// ---------------------------------------------------------------- roupa
/** Suaviza a malha da roupa e garante folga em relação à pele. */
function vestir(pos, faces, corpoPos, corpoFaces, suavizar) {
  const n = pos.length / 3, viz = Array.from({ length: n }, () => new Set());
  for (const f of faces) for (let k = 0; k < 4; k++) { viz[f[k]].add(f[(k + 1) % 4]); viz[f[(k + 1) % 4]].add(f[k]); }
  let p = Float64Array.from(pos);
  for (let it = 0; it < 6; it++) {
    const q = p.slice();
    for (let i = 0; i < n; i++) {
      const s = suavizar(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); if (!s || !viz[i].size) continue;
      for (let k = 0; k < 3; k++) { let m = 0; for (const j of viz[i]) m += p[j * 3 + k]; q[i * 3 + k] = p[i * 3 + k] * (1 - s) + s * m / viz[i].size; }
    }
    p = q;
  }
  // afasta da pele: distância até o plano do vértice de pele mais próximo
  const tri = triangular(corpoFaces), N = normais(corpoPos, tri), cel = new Map(), T = 0.03, ch = (x, y, z) => `${Math.floor(x / T)},${Math.floor(y / T)},${Math.floor(z / T)}`;
  for (let i = 0; i < corpoPos.length / 3; i++) { const c = ch(corpoPos[i * 3], corpoPos[i * 3 + 1], corpoPos[i * 3 + 2]); if (!cel.has(c)) cel.set(c, []); cel.get(c).push(i); }
  const FOLGA = 0.0045;
  for (let i = 0; i < n; i++) for (let it = 0; it < 3; it++) {
    const [x, y, z] = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]; let m = 9, b = -1;
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (let e = -1; e <= 1; e++) for (const j of cel.get(ch(x + a * T, y + c * T, z + e * T)) ?? []) {
      const dd = (corpoPos[j * 3] - x) ** 2 + (corpoPos[j * 3 + 1] - y) ** 2 + (corpoPos[j * 3 + 2] - z) ** 2; if (dd < m) { m = dd; b = j; }
    }
    if (b < 0) break;
    const s = (x - corpoPos[b * 3]) * N[b * 3] + (y - corpoPos[b * 3 + 1]) * N[b * 3 + 1] + (z - corpoPos[b * 3 + 2]) * N[b * 3 + 2];
    if (s >= FOLGA) break;
    for (let k = 0; k < 3; k++) p[i * 3 + k] += N[b * 3 + k] * (FOLGA - s);
  }
  return Float32Array.from(p);
}

// ---------------------------------------------------------------- linha de produção
const raizMH = process.argv[2];
if (!raizMH) { console.error('Uso: node ferramentas/gerar-corpos.mjs <pasta do makehuman>'); process.exit(1); }
const mh = new MakeHuman(raizMH), destino = path.join(RAIZ, 'modelos'); mkdirSync(destino, { recursive: true });

/** Renumera um conjunto de faces: devolve { ids (vértices originais), faces }. */
function recortar(faces) {
  const mapa = new Map(), ids = [];
  const f = faces.map((q) => q.v.map((v) => { if (!mapa.has(v)) { mapa.set(v, ids.length); ids.push(v); } return mapa.get(v); }));
  return { ids, faces: f, plano: Uint32Array.from(f.flat()), mapa };
}
const pegar = (r, ids) => Float32Array.from(ids.flatMap((i) => [r[i * 3], r[i * 3 + 1], r[i * 3 + 2]]));

const corpos = {};
for (const modelo of Object.keys(MODELOS)) {
  const J = articulacoes(MODELOS[modelo].ombro), { r, dedo, olho } = ajustar(mh, mh.formar(formas(modelo)), J);
  corpos[modelo] = { J, r, dedo, olho };
}
const H = corpos.homem.r, faceMedia = (f, k) => f.v.reduce((s, i) => s + H[i * 3 + k], 0) / f.v.length;

// corpo sem os pés (ficam dentro do tênis); roupa recortada da malha de vestir
const fCorpo = mh.grupos.body.filter((f) => { const y = faceMedia(f, 1), z = faceMedia(f, 2); return y > 0.078 && !(z > 0.035 && y < 0.150); }), corpo = recortar(fCorpo);
const fRoupa = mh.grupos['helper-tights'].filter((f) => { const y = faceMedia(f, 1), x = Math.abs(faceMedia(f, 0)); return y > 0.56 && y < 1.58 && x < 0.30; }), roupa = recortar(fRoupa);
const olhos = recortar([...mh.grupos['helper-l-eye'], ...mh.grupos['helper-r-eye']]);

// UV do mapa muscular: ilha principal do corpo, dobrada ao meio (os lados são iguais)
const MEIO = 0.38, UV = { u: 0.375, v0: 0.135, v1: 0.982 };
const LADO_E_DIREITA = (() => { const f = fCorpo.find((q) => Math.abs(mh.vt[q.t[0]][1] - 0.65) < 0.02 && faceMedia(q, 0) > 0.05 && mh.vt[q.t[0]][0] < 0.6); return mh.vt[f.t[0]][0] > MEIO; })();
const ilha = new Set(); // faces ligadas entre si na UV, a partir de uma face do peito
{
  const porT = new Map(); fCorpo.forEach((f, i) => f.t.forEach((t) => { if (!porT.has(t)) porT.set(t, []); porT.get(t).push(i); }));
  const fila = [fCorpo.findIndex((f) => { const [u, v] = mh.vt[f.t[0]]; return Math.abs(u - MEIO) < 0.01 && Math.abs(v - 0.65) < 0.02; })]; ilha.add(fila[0]);
  while (fila.length) for (const t of fCorpo[fila.pop()].t) for (const i of porT.get(t)) if (!ilha.has(i)) { ilha.add(i); fila.push(i); }
}
const uvCorpo = new Float32Array(fCorpo.length * 8).fill(-1);
fCorpo.forEach((f, i) => { if (ilha.has(i)) f.t.forEach((t, k) => { const [u, v] = mh.vt[t]; uvCorpo[i * 8 + k * 2] = Math.abs(u - MEIO) / UV.u; uvCorpo[i * 8 + k * 2 + 1] = (v - UV.v0) / (UV.v1 - UV.v0); }); });

const pele = pegar(H, corpo.ids), pl = planejarSubdivisao(corpo.plano, corpo.ids.length), pele1 = subdividir(pl, pele, 3);
// cantos de UV acompanham a subdivisão (cada face vira quatro)
const uv1 = new Float32Array(pl.novas.length * 2);
for (let f = 0; f < fCorpo.length; f++) {
  const c = [0, 1, 2, 3].map((k) => [uvCorpo[f * 8 + k * 2], uvCorpo[f * 8 + k * 2 + 1]]), med = (...l) => [0, 1].map((j) => l.reduce((s, a) => s + a[j], 0) / l.length);
  for (let k = 0; k < 4; k++) [c[k], med(c[k], c[(k + 1) % 4]), med(...c), med(c[k], c[(k + 3) % 4])].forEach((p, m) => uv1.set(p, f * 32 + k * 8 + m * 2));
}
const ladoE = fCorpo.map((f) => f.t.reduce((s, t) => s + mh.vt[t][0], 0) / 4 > MEIO === LADO_E_DIREITA);
const { porcoes, alturas } = assarMapa({ pos: pele1, faces: pl.novas, uv: uv1, usar: (k) => ladoE[k >> 2], destino });
const esparso = (P) => { // pesos por músculo: só os vértices com valor
  const idx = [], val = [], ini = [0];
  for (const w of P) { w.forEach((x, i) => { const b = Math.round(x * 255); if (b > 2) { idx.push(i); val.push(b); } }); ini.push(idx.length); }
  return { idx: Uint16Array.from(idx), val: Uint8Array.from(val), ini: Uint32Array.from(ini) };
};
const pesosCorpo = pesosPorVertice(pele, porcoes), roupaH = pegar(H, roupa.ids);
const perto = Array.from({ length: roupa.ids.length }, (_, i) => { // a roupa herda os pesos da pele logo abaixo
  let m = 9, b = 0;
  for (let k = 0; k < pele.length; k += 3) { const q = (pele[k] - roupaH[i * 3]) ** 2 + (pele[k + 1] - roupaH[i * 3 + 1]) ** 2 + (pele[k + 2] - roupaH[i * 3 + 2]) ** 2; if (q < m) { m = q; b = k / 3; } }
  return b;
});
const pc = esparso(pesosCorpo), pr = esparso(pesosCorpo.map((w) => Float32Array.from(perto, (v) => w[v])));
gravarPacote(path.join(destino, 'base.bin'), {
  corpoFaces: Uint16Array.from(corpo.plano), corpoUV: Uint16Array.from(uvCorpo, (x) => (x < 0 ? 65535 : Math.round(lim(x) * 65000))), corpoAltura: alturas,
  corpoPesoIdx: pc.idx, corpoPesoVal: pc.val, corpoPesoIni: pc.ini,
  roupaFaces: Uint16Array.from(roupa.plano), roupaPesoIdx: pr.idx, roupaPesoVal: pr.val, roupaPesoIni: pr.ini,
  olhosFaces: Uint16Array.from(olhos.plano),
});

/** Alisa a pele num raio em volta de um ponto (peito feminino: superfície lisa sob a roupa). */
function alisar(r, faces, centro, raio) {
  const viz = new Map();
  for (const f of faces) f.v.forEach((v, k) => { const o = f.v[(k + 1) % f.v.length]; for (const [a, b] of [[v, o], [o, v]]) { if (!viz.has(a)) viz.set(a, new Set()); viz.get(a).add(b); } });
  const alvo = [...viz.keys()].map((i) => [i, 1 - suave(raio * 0.55, raio, Math.hypot(Math.abs(r[i * 3]) - centro[0], r[i * 3 + 1] - centro[1], r[i * 3 + 2] - centro[2]))]).filter(([, w]) => w > 0);
  for (let it = 0; it < 60; it++) {
    const novo = alvo.map(([i, w]) => [0, 1, 2].map((k) => { let m = 0; for (const j of viz.get(i)) m += r[j * 3 + k]; return r[i * 3 + k] * (1 - w * 0.6) + w * 0.6 * m / viz.get(i).size; }));
    alvo.forEach(([i], n) => novo[n].forEach((v, k) => { r[i * 3 + k] = v; }));
  }
}
{ // ponto mais à frente do peito
  const r = corpos.mulher.r; let c = [0, 0, -1];
  for (const i of corpo.ids) if (r[i * 3] > 0.04 && r[i * 3] < 0.14 && r[i * 3 + 1] > 1.24 && r[i * 3 + 1] < 1.42 && r[i * 3 + 2] > c[2]) c = [r[i * 3], r[i * 3 + 1], r[i * 3 + 2]];
  alisar(r, fCorpo, c, 0.034);
}

for (const [modelo, { J, r, dedo, olho }] of Object.entries(corpos)) {
  const pos = pegar(r, corpo.ids), maos = {};
  for (const estado of ['fechada', 'aberta']) {
    const m = posarMao(mh, r, J, dedo, estado === 'fechada'), ids = [], p = [];
    m.ids.forEach((i, k) => { const n = corpo.mapa.get(i); if (n !== undefined) { ids.push(n); p.push(...m.pos.slice(k * 3, k * 3 + 3)); } });
    maos[estado] = { ids: Uint16Array.from(ids), pos: Float32Array.from(p) };
  }
  const topo = (x, y) => (modelo === 'mulher' && y > 1.22 && y < 1.44 ? 0.55 : 0.30);
  const pr2 = vestir(pegar(r, roupa.ids), roupa.faces, pos, corpo.plano, topo);
  gravarPacote(path.join(destino, `${modelo}.bin`), {
    corpo: pos, maoIds: maos.fechada.ids, maoFechada: maos.fechada.pos, maoAberta: maos.aberta.pos, roupa: pr2,
    olhos: pegar(r, olhos.ids), olhoCentro: Float32Array.from(olho('l-eye').toArray()),
  });
  console.log(`✓ ${modelo}: ${corpo.ids.length} vértices de pele, ${roupa.ids.length} de roupa`);
}

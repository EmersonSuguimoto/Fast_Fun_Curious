// Monta o manequim: malha humana, camada muscular, roupa, olhos, cabelo e tênis, tudo preso ao esqueleto.
import * as THREE from 'three';
import { gerarMalha } from './sdf.js';
import { MODELOS, primsTenis } from './corpo.js';
import { IDS, NOMES_MUSCULOS } from './musculos.js';
import { OSSOS, criarEsqueleto, suave } from './esqueleto.js';
import { normais, planejarSubdivisao, subdividir, triangular } from './malha.js';
import { buscarPacote } from './pacote.js';
import { cascas, materialCabelo, primsCoque } from './cabelo.js';
import { COR_ROSTO, materialOlho, materialPele, materialRoupa } from './pele.js';

const CORES = {
  homem: { uPele: 0xb9805c, uCabelo: 0x1d1511, uLabio: 0x9c5a4a },
  mulher: { uPele: 0xc68f6c, uCabelo: 0x2a1a12, uLabio: 0xa65a52 },
};

// ---------------------------------------------------------------- dados comuns aos dois modelos
let comum;
const carregarComum = () => (comum ??= (async () => {
  const tex = (arq, filtro) => new THREE.TextureLoader().loadAsync(`/modelos/${arq}.png`).then((t) => {
    t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = filtro; t.minFilter = filtro ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter;
    t.magFilter = filtro ? THREE.LinearFilter : THREE.NearestFilter; t.anisotropy = filtro ? 8 : 1; return t;
  });
  const [b, mapa, ids] = await Promise.all([buscarPacote('base'), tex('musculos', true), tex('musculos-id', false)]);
  const pele = topologia(b.corpoFaces, b.corpoUV), roupa = topologia(b.roupaFaces), olhos = topologia(b.olhosFaces);
  const pesos = (pl, pre) => IDS.map((_, m) => {
    const w = new Float32Array(pl.nv);
    for (let k = b[`${pre}PesoIni`][m]; k < b[`${pre}PesoIni`][m + 1]; k++) w[b[`${pre}PesoIdx`][k]] = b[`${pre}PesoVal`][k] / 255;
    return subdividir(pl, w, 1, true);
  });
  return { b, mapa, ids, pele, roupa, olhos, pesosPele: pesos(pele.pl, 'corpo'), pesosRoupa: pesos(roupa.pl, 'roupa') };
})());

/** Prepara subdivisão, triângulos e cantos únicos (vértice + UV) de um conjunto de quadriláteros. */
function topologia(faces16, uv16) {
  const faces = Uint32Array.from(faces16); let nv = 0; for (const v of faces) nv = Math.max(nv, v + 1);
  const pl = planejarSubdivisao(faces, nv), nc = pl.novas.length;
  if (!uv16) return { pl, tri: triangular(pl.novas), origem: null };
  const uv = new Float32Array(nc * 2), c = [[], [], [], []];
  for (let f = 0; f < pl.nf; f++) {
    for (let k = 0; k < 4; k++) { const u = uv16[f * 8 + k * 2]; c[k] = u === 65535 ? [-1, -1] : [u / 65000, uv16[f * 8 + k * 2 + 1] / 65000]; }
    const med = (...l) => [0, 1].map((j) => l.reduce((s, a) => s + a[j], 0) / l.length);
    for (let k = 0; k < 4; k++) [c[k], med(c[k], c[(k + 1) % 4]), med(...c), med(c[k], c[(k + 3) % 4])].forEach((p, m) => uv.set(p, f * 32 + k * 8 + m * 2));
  }
  const mapa = new Map(), origem = [], uvs = [], quads = new Uint32Array(nc);
  for (let k = 0; k < nc; k++) {
    const v = pl.novas[k], ch = `${v},${Math.round(uv[k * 2] * 16384)},${Math.round(uv[k * 2 + 1] * 16384)}`;
    let i = mapa.get(ch); if (i === undefined) { i = origem.length; mapa.set(ch, i); origem.push(v); uvs.push(uv[k * 2], uv[k * 2 + 1]); }
    quads[k] = i;
  }
  return { pl, tri: triangular(pl.novas), origem: Uint32Array.from(origem), uv: Float32Array.from(uvs), indice: triangular(quads) };
}
const espalhar = (dado, d, origem) => { if (!origem) return dado; const r = new Float32Array(origem.length * d); origem.forEach((v, i) => { for (let j = 0; j < d; j++) r[i * d + j] = dado[v * d + j]; }); return r; };

export class Manequim {
  /** Carrega e monta um modelo: `homem` ou `mulher`. */
  static async criar(modelo = 'homem') {
    if (!MODELOS[modelo]) throw new Error(`Manequim "${modelo}" não existe. Opções: ${Object.keys(MODELOS).join(', ')}`);
    const [c, m] = await Promise.all([carregarComum(), buscarPacote(modelo)]);
    return new Manequim(modelo, c, m);
  }

  constructor(modelo, c, m) {
    this.modelo = modelo; this.M = MODELOS[modelo]; this.esq = criarEsqueleto(modelo); this.raiz = new THREE.Group();
    const cor = (h) => ({ value: new THREE.Color(h) }), v = (x) => ({ value: x });
    this.tabela = new THREE.DataTexture(new Uint8Array(64 * 4), 64, 1);
    this.uni = {
      ...Object.fromEntries(Object.entries(CORES[modelo]).map(([k, h]) => [k, cor(h)])),
      uHomem: v(modelo === 'homem' ? 1 : 0), uTop: v(modelo === 'mulher' ? 1 : 0), uTecido: cor(0x23262b), uFaixa: cor(0xf2a33a),
      uPrim: cor(0xb9190e), uSec: cor(0xd07420), uMusculo: cor(0x8d4a40), uFascia: cor(0xb99a88), uTendao: cor(0xd8c9b4),
      uMapa: v(c.mapa), uIds: v(c.ids), uTabela: v(this.tabela), uBrilho: v(0.2), uFlex: v(0), uFundo: v(0), uJanela: v(1), uRaio: v(0),
    };
    const { REPOUSO } = this.esq;
    // ossos planos: cada um guarda pivô atual + rotação; a inversa é só a translação do repouso
    this.ossos = OSSOS.map((n) => { const b = new THREE.Bone(); b.name = n; b.position.fromArray(REPOUSO[n]); return b; });
    this.ossos.forEach((b) => this.raiz.add(b));
    this.esqueleto = new THREE.Skeleton(this.ossos, OSSOS.map((n) => new THREE.Matrix4().makeTranslation(...REPOUSO[n].map((x) => -x))));

    this._corpo(c, m); this._vestir(c, m); this._olhos(c, m); this._tenis();
    this.mao = {}; this._mao('E', false); this._mao('D', false);
  }

  _corpo(c, m) {
    const { pl, tri, origem, uv, indice } = c.pele, def = this.M.definicao, alt = c.b.corpoAltura;
    const montar = (ids, pos) => { // malha-base com a mão num estado → subdividida, com relevo muscular e normais
      const base = Float32Array.from(m.corpo); ids.forEach((i, k) => base.set(pos.subarray(k * 3, k * 3 + 3), i * 3));
      const p = subdividir(pl, base, 3), n = normais(p, tri);
      for (let i = 0; i < alt.length; i++) if (alt[i]) { const d = (alt[i] / 255 - 0.62) * def; for (let j = 0; j < 3; j++) p[i * 3 + j] += n[i * 3 + j] * d; }
      return { p, n: normais(p, tri) };
    };
    const fechada = montar(m.maoIds, m.maoFechada), aberta = montar(m.maoIds, m.maoAberta), repouso = subdividir(pl, m.corpo, 3);
    const J = this.esq.J, n = origem.length;
    const g = this._geometria(espalhar(fechada.p, 3, origem), espalhar(fechada.n, 3, origem), indice, espalhar(repouso, 3, origem));
    g.setAttribute('aUV', new THREE.BufferAttribute(uv, 2));
    // onde a pele pode se abrir: tronco, braços e pernas, sumindo aos poucos em punho e tornozelo
    const livre = new Float32Array(n), r = g.getAttribute('aRep').array, d = J.dirBraco;
    for (let i = 0; i < n; i++) {
      const ax = Math.abs(r[i * 3]), y = r[i * 3 + 1], s = (ax - J.punho[0]) * d[0] + (y - J.punho[1]) * d[1];
      livre[i] = uv[i * 2] < 0 ? 0 : (y > 1.05 ? 1 - suave(-0.050, -0.015, s) : suave(0.115, 0.150, y));
    }
    this.livre = livre; this.pesosMusculos = Object.fromEntries(IDS.map((id, k) => [id, espalhar(c.pesosPele[k], 1, origem)]));
    this.corpo = this._pele(g, materialPele(this.uni, COR_ROSTO[this.modelo]));
    this._cabelo({ pos: fechada.p, nor: fechada.n, rep: repouso, tri });
    // vértices de cada mão, para trocar entre fechada e aberta
    this.estados = {};
    for (const l of ['E', 'D']) {
      const ids = []; for (let i = 0; i < n; i++) { const v = origem[i]; if ((r[i * 3] > 0) === (l === 'E') && [0, 1, 2].some((k) => Math.abs(fechada.p[v * 3 + k] - aberta.p[v * 3 + k]) > 1e-6 || Math.abs(fechada.n[v * 3 + k] - aberta.n[v * 3 + k]) > 1e-4)) ids.push(i); }
      this.estados[l] = { ids, origem, fechada, aberta };
    }
  }

  _mao(l, aberta) {
    if (this.mao[l] === aberta) return; this.mao[l] = aberta;
    const { ids, origem } = this.estados[l], e = this.estados[l][aberta ? 'aberta' : 'fechada'], g = this.corpo.geometry, P = g.getAttribute('position'), N = g.getAttribute('normal');
    for (const i of ids) for (let k = 0; k < 3; k++) { P.array[i * 3 + k] = e.p[origem[i] * 3 + k]; N.array[i * 3 + k] = e.n[origem[i] * 3 + k]; }
    P.needsUpdate = N.needsUpdate = true;
  }

  _vestir(c, m) {
    const { pl, tri } = c.roupa, p = subdividir(pl, m.roupa, 3), g = this._geometria(p, normais(p, tri), tri, p);
    g.setAttribute('aUV', new THREE.BufferAttribute(new Float32Array(p.length / 3 * 2), 2));
    this.pesosRoupa = Object.fromEntries(IDS.map((id, k) => [id, c.pesosRoupa[k]]));
    this.roupa = this._pele(g, materialRoupa(this.uni)); this.roupa.renderOrder = 5;
  }

  _olhos(c, m) {
    const { pl, tri } = c.olhos, p = subdividir(pl, m.olhos, 3), g = this._geometria(p, normais(p, tri), tri, p, () => [['cabeca', 1]]);
    const o = new Float32Array(p.length), q = m.olhoCentro;
    for (let i = 0; i < p.length; i += 3) { const s = p[i] < 0 ? -1 : 1; o[i] = p[i] - s * q[0]; o[i + 1] = p[i + 1] - q[1]; o[i + 2] = p[i + 2] - q[2]; }
    g.setAttribute('aOlho', new THREE.BufferAttribute(o, 3));
    this._pele(g, materialOlho(this.uni));
  }

  _cabelo(malha) {
    const { P, Q, R, H, T } = cascas(this.modelo, malha), g = this._geometria(P, Q, T, R);
    g.setAttribute('aCasca', new THREE.BufferAttribute(H, 1)); this._pele(g, materialCabelo(this.uni, this.modelo));
    if (this.modelo !== 'mulher') return;
    const m = gerarMalha(primsCoque(), { passo: 0.004 }), c = this._geometria(m.posicoes, m.normais, m.indices, m.posicoes, () => [['cabeca', 1]]);
    c.setAttribute('aCasca', new THREE.BufferAttribute(new Float32Array(m.posicoes.length / 3).fill(1), 1));
    this._pele(c, materialCabelo(this.uni, 'mulher', true));
  }

  _tenis() {
    const m = gerarMalha(primsTenis(), { passo: 0.004 }), e = this.M.tenis, p = m.posicoes, mat = materialTenis(this.uni);
    for (let i = 0; i < p.length; i += 3) { p[i] = 0.112 + (p[i] - 0.112) * e; p[i + 2] = 0.118 + (p[i + 2] - 0.118) * (0.4 + 0.6 * e); }
    for (const l of ['E', 'D']) {
      const q = p.slice(), n = m.normais.slice(), ix = m.indices.slice();
      if (l === 'D') { for (let i = 0; i < q.length; i += 3) { q[i] *= -1; n[i] *= -1; } for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; }
      const g = this._geometria(q, n, ix, q, (_x, _y, z) => { const d = suave(0.085, 0.140, z); return [['pe' + l, 1 - d], ['dedos' + l, d]]; });
      g.setAttribute('aOclusao', new THREE.BufferAttribute(m.oclusao, 1));
      this._pele(g, mat);
    }
  }

  /** Geometria presa ao esqueleto; os pesos saem da posição de repouso. */
  _geometria(p, n, indice, repouso, pesos = this.esq.pesosPele) {
    const g = new THREE.BufferGeometry(), nv = p.length / 3, ind = new Uint16Array(nv * 4), pes = new Float32Array(nv * 4);
    for (let i = 0; i < nv; i++) pesos(repouso[i * 3], repouso[i * 3 + 1], repouso[i * 3 + 2]).forEach(([osso, w], k) => { ind[i * 4 + k] = OSSOS.indexOf(osso); pes[i * 4 + k] = w; });
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setIndex(new THREE.BufferAttribute(indice, 1));
    g.setAttribute('aRep', new THREE.BufferAttribute(Float32Array.from(repouso), 3)); g.setAttribute('aAtiv', new THREE.BufferAttribute(new Float32Array(nv * 4), 4));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(ind, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(pes, 4));
    return g;
  }

  _pele(g, mat) {
    const m = new THREE.SkinnedMesh(g, mat);
    m.bind(this.esqueleto, new THREE.Matrix4());
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    this.raiz.add(m);
    return m;
  }

  /** Define quais músculos acendem. */
  ativar(primarios = [], secundarios = []) {
    for (const id of [...primarios, ...secundarios]) if (!NOMES_MUSCULOS[id]) throw new Error(`Músculo desconhecido: ${id}`);
    const t = this.tabela.image.data; t.fill(0);
    for (const id of primarios) t[(IDS.indexOf(id) + 1) * 4] = 255;
    for (const id of secundarios) t[(IDS.indexOf(id) + 1) * 4 + 1] = 255;
    this.tabela.needsUpdate = true;
    this.uni.uFundo.value = primarios.concat(secundarios).includes('romboides') ? 1 : 0;
    for (const [malha, pesos, livre] of [[this.corpo, this.pesosMusculos, this.livre], [this.roupa, this.pesosRoupa]]) {
      const a = malha.geometry.getAttribute('aAtiv'), n = a.count;
      for (let i = 0; i < n; i++) {
        let p = 0, s = 0; for (const id of primarios) p = Math.max(p, pesos[id][i]); for (const id of secundarios) s = Math.max(s, pesos[id][i]);
        a.array.set([p, s, p * p, livre ? livre[i] : 1], i * 4);
      }
      a.needsUpdate = true;
    }
  }

  /** Quanto dos músculos internos aparece: `janela` abre só os trabalhados; `corpo` mostra a musculatura toda. De 0 a 1. */
  revelar({ janela = 1, corpo = 0 } = {}) { this.uni.uJanela.value = janela; this.uni.uRaio.value = corpo; }

  /** Aplica uma pose e devolve o resultado do solver (pegadas, ponto(), avisos). */
  posar(pose, esforco = 0) {
    const r = this.esq.resolverPose(pose);
    this.ossos.forEach((b) => { const o = r.ossos[b.name]; b.position.copy(o.p); b.quaternion.copy(o.q); });
    for (const l of ['E', 'D']) this._mao(l, r.pegadas[l].aberta);
    this.uni.uBrilho.value = 0.02 + 0.15 * esforco;
    this.uni.uFlex.value = 0.0045 * esforco;
    return r;
  }
}

function materialTenis(uni) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x2b2f35, roughness: 0.72 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute float aOclusao; attribute vec3 aRep; varying float vOcl; varying vec3 vRep;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vOcl = aOclusao; vRep = aRep;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 uFaixa; varying float vOcl; varying vec3 vRep;`)
      .replace('#include <color_fragment>', `
        float w = fwidth(vRep.y) + 1e-5;
        diffuseColor.rgb = mix(vec3(0.86, 0.85, 0.82), diffuseColor.rgb, smoothstep(0.026 - w, 0.026 + w, vRep.y));
        float g = abs(vRep.z - 0.018 - (vRep.y - 0.05) * -0.55);
        float lat = smoothstep(0.024, 0.030, vRep.y) * (1.0 - smoothstep(0.066, 0.070, vRep.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, uFaixa, lat * (1.0 - smoothstep(0.007, 0.0085, g)));
        diffuseColor.rgb *= mix(0.45, 1.0, vOcl);`);
  };
  return mat;
}

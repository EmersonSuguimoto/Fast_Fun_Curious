// Monta o manequim: gera as malhas (corpo, luvas, tênis), liga aos ossos e pinta os músculos.
import * as THREE from 'three';
import { gerarMalha } from './sdf.js';
import { PRIMS_CORPO, PRIMS_MUSCULOS, primsMao, primsTenis } from './corpo.js';
import { OSSOS, REPOUSO, pesosPele, resolverPose, suave } from './esqueleto.js';

const PASSO_CORPO = 0.0062;

function geometria(m) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.posicoes, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.normais, 3));
  g.setAttribute('aOclusao', new THREE.BufferAttribute(m.oclusao, 1));
  g.setIndex(new THREE.BufferAttribute(m.indices, 1));
  return g;
}

function espelhar(g) {
  const r = g.clone();
  for (const n of ['position', 'normal']) { const a = r.getAttribute(n); for (let i = 0; i < a.count; i++) a.setX(i, -a.getX(i)); }
  const ix = r.index.array;
  for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
  return r;
}

function aplicarPele(g, funcaoPesos) {
  const pos = g.getAttribute('position'), n = pos.count;
  const ind = new Uint16Array(n * 4), pes = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    funcaoPesos(pos.getX(i), pos.getY(i), pos.getZ(i)).forEach(([osso, p], k) => { ind[i * 4 + k] = OSSOS.indexOf(osso); pes[i * 4 + k] = p; });
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(ind, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(pes, 4));
}

/** Por vértice: peso de cada músculo, sulco entre ventres e coordenada das fibras. */
function anatomiaPorVertice(g) {
  const pos = g.getAttribute('position'), n = pos.count;
  const ids = [...new Set(PRIMS_MUSCULOS.map((p) => p.musculo))];
  const pesos = Object.fromEntries(ids.map((i) => [i, new Float32Array(n)]));
  const sulco = new Float32Array(n), fibra = new Float32Array(n);
  const S = 0.0032;
  for (let i = 0; i < n; i++) {
    const x = Math.abs(pos.getX(i)), y = pos.getY(i), z = pos.getZ(i);
    let d1 = 1, d2 = 1, total = Math.exp(-0.0075 / S);
    const loc = {};
    for (const p of PRIMS_MUSCULOS) {
      const M = 0.03;
      if (x < p.min[0] - M || y < p.min[1] - M || z < p.min[2] - M || x > p.max[0] + M || y > p.max[1] + M || z > p.max[2] + M) continue;
      const d = Math.max(0, p.d(x, y, z)), e = Math.exp(-d / S);
      loc[p.musculo] = (loc[p.musculo] ?? 0) + e; total += e;
      if (d < d1) { d2 = d1; d1 = d; fibra[i] = p.u(x, y, z); } else if (d < d2) d2 = d;
    }
    for (const id in loc) pesos[id][i] = loc[id] / total;
    sulco[i] = (1 - suave(0, 0.0055, d2 - d1)) * (1 - suave(0.003, 0.011, d1));
  }
  g.setAttribute('aSulco', new THREE.BufferAttribute(sulco, 1));
  g.setAttribute('aFibra', new THREE.BufferAttribute(fibra, 1));
  g.setAttribute('aAtiv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  g.setAttribute('aRep', new THREE.BufferAttribute(new Float32Array(pos.array), 3));
  return pesos;
}

function materialCorpo(uni) {
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.52, metalness: 0, clearcoat: 0.22, clearcoatRoughness: 0.42 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aAtiv; attribute float aFibra; varying float vFibra; attribute float aSulco; attribute float aOclusao; attribute vec3 aRep;
        uniform float uFlex; varying vec2 vAtiv; varying float vSulco; varying float vOcl; varying vec3 vRep;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed += objectNormal * aAtiv.x * uFlex * (1.0 - aSulco * 0.8);
        vAtiv = aAtiv; vFibra = aFibra; vSulco = aSulco; vOcl = aOclusao; vRep = aRep;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uPele, uShort, uFaixa, uPrim, uSec; uniform float uBrilho;
        varying vec2 vAtiv; varying float vFibra; varying float vSulco; varying float vOcl; varying vec3 vRep;
        float degrau(float a, float v){ float w = fwidth(v) * 0.75 + 1e-5; return smoothstep(a - w, a + w, v); }`)
      .replace('#include <color_fragment>', `
        float ocl = mix(0.50, 1.0, vOcl);
        vec3 cor = uPele;
        float bainha = 0.700 + 0.10 * (abs(vRep.x) - 0.11);
        float cintura = 1.028 - 0.18 * max(vRep.z, 0.0);
        float dentro = degrau(bainha, vRep.y) * (1.0 - degrau(cintura, vRep.y));
        float faixa = dentro * max(1.0 - degrau(bainha + 0.010, vRep.y), degrau(cintura - 0.024, vRep.y));
        cor = mix(cor, uShort, dentro); cor = mix(cor, uFaixa, faixa);
        cor *= mix(1.0, 0.70, vSulco * (1.0 - dentro * 0.8));
        float a1 = smoothstep(0.18, 0.72, vAtiv.x), a2 = smoothstep(0.18, 0.72, vAtiv.y);
        float fu = vFibra / 0.0052, nitidez = 1.0 - smoothstep(0.18, 0.45, fwidth(fu));
        float fibra = 1.0 - 0.26 * nitidez * (0.5 + 0.5 * sin(fu * 6.28318 + 1.3 * sin(fu * 1.7)));
        cor = mix(cor, uSec * fibra * mix(1.0, 0.66, vSulco), a2 * 0.95);
        cor = mix(cor, uPrim * fibra * mix(1.0, 0.45, vSulco), a1 * 0.98);
        diffuseColor.rgb = cor * ocl;`)
      .replace('#include <emissivemap_fragment>', `
        totalEmissiveRadiance += uPrim * a1 * uBrilho * fibra * (1.0 - 0.7 * vSulco) * ocl;
        totalEmissiveRadiance += uSec * a2 * uBrilho * 0.35 * ocl;`);
  };
  return mat;
}

function materialSimples(cor, uni, faixaTenis) {
  const mat = new THREE.MeshStandardMaterial({ color: cor, roughness: 0.72 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute float aOclusao; varying float vOcl; varying vec3 vRep;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vOcl = aOclusao; vRep = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 uFaixa; varying float vOcl; varying vec3 vRep;`)
      .replace('#include <color_fragment>', faixaTenis ? `
        float w = fwidth(vRep.y) + 1e-5;
        diffuseColor.rgb = mix(vec3(0.86, 0.85, 0.82), diffuseColor.rgb, smoothstep(0.026 - w, 0.026 + w, vRep.y));
        float g = abs(vRep.z - 0.018 - (vRep.y - 0.05) * -0.55);
        float lat = smoothstep(0.024, 0.030, vRep.y) * (1.0 - smoothstep(0.066, 0.070, vRep.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, uFaixa, lat * (1.0 - smoothstep(0.007, 0.0085, g)));
        diffuseColor.rgb *= mix(0.45, 1.0, vOcl);` : `
        float w = fwidth(vRep.y) + 1e-5;
        float f = smoothstep(-0.030 - w, -0.030 + w, vRep.y) * (1.0 - smoothstep(-0.014 - w, -0.014 + w, vRep.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, uFaixa, f);
        diffuseColor.rgb *= mix(0.40, 1.0, vOcl);`);
  };
  return mat;
}

export class Manequim {
  constructor() {
    this.raiz = new THREE.Group();
    this.uni = {
      uPele: { value: new THREE.Color(0xcbc6bd) }, uShort: { value: new THREE.Color(0x24272c) }, uFaixa: { value: new THREE.Color(0xf2a33a) },
      uPrim: { value: new THREE.Color(0xc21109) }, uSec: { value: new THREE.Color(0xe07c1e) }, uBrilho: { value: 0.3 }, uFlex: { value: 0 },
    };
    // ossos planos: cada um guarda pivô atual + rotação; a inversa é só a translação do repouso
    this.ossos = OSSOS.map((n) => { const b = new THREE.Bone(); b.name = n; b.position.fromArray(REPOUSO[n]); return b; });
    this.ossos.forEach((b) => this.raiz.add(b));
    const inversas = OSSOS.map((n) => new THREE.Matrix4().makeTranslation(...REPOUSO[n].map((v) => -v)));
    this.esqueleto = new THREE.Skeleton(this.ossos, inversas);

    const corpo = geometria(gerarMalha(PRIMS_CORPO, { passo: PASSO_CORPO, espelho: true }));
    aplicarPele(corpo, pesosPele);
    this.pesosMusculos = anatomiaPorVertice(corpo);
    this.corpo = this._pele(corpo, materialCorpo(this.uni));

    const matTenis = materialSimples(0x2b2f35, this.uni, true), matLuva = materialSimples(0x24272c, this.uni, false);
    const tenis = geometria(gerarMalha(primsTenis(), { passo: 0.005 }));
    for (const [l, g] of [['E', tenis], ['D', espelhar(tenis)]]) {
      aplicarPele(g, (_x, _y, z) => { const d = suave(0.085, 0.140, z); return [['pe' + l, 1 - d], ['dedos' + l, d]]; });
      this._pele(g, matTenis);
    }
    this.maos = {};
    for (const aberta of [false, true]) {
      const g = geometria(gerarMalha(primsMao(aberta), { passo: 0.0032 }));
      for (const [l, gg] of [['E', g], ['D', espelhar(g)]]) {
        const m = new THREE.Mesh(gg, matLuva); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
        this.raiz.add(m); (this.maos[l] ??= {})[aberta ? 'aberta' : 'pegada'] = m;
      }
    }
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
    const a = this.corpo.geometry.getAttribute('aAtiv');
    a.array.fill(0);
    const soma = (ids, k) => { for (const id of ids) { const p = this.pesosMusculos[id]; if (!p) throw new Error(`Músculo desconhecido: ${id}`); for (let i = 0; i < p.length; i++) a.array[i * 2 + k] += p[i]; } };
    soma(primarios, 0); soma(secundarios, 1);
    a.needsUpdate = true;
  }

  /** Aplica uma pose e devolve o resultado do solver (pegadas, ponto(), avisos). */
  posar(pose, esforco = 0) {
    const r = resolverPose(pose);
    this.ossos.forEach((b) => { const o = r.ossos[b.name]; b.position.copy(o.p); b.quaternion.copy(o.q); });
    for (const l of ['E', 'D']) {
      const p = r.pegadas[l], par = this.maos[l];
      par.pegada.visible = !p.aberta; par.aberta.visible = p.aberta;
      const m = p.aberta ? par.aberta : par.pegada;
      m.position.copy(p.punho); m.quaternion.copy(p.q);
    }
    this.uni.uBrilho.value = 0.06 + 0.40 * esforco;
    this.uni.uFlex.value = 0.0045 * esforco;
    return r;
  }
}

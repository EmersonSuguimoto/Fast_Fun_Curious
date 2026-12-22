// Equipamentos de academia, todos construídos em código. Medidas em metros; y=0 é o piso.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const MAT = {
  aco: new THREE.MeshStandardMaterial({ color: 0xc9ccd1, metalness: 0.95, roughness: 0.28 }),
  cromo: new THREE.MeshStandardMaterial({ color: 0xe4e6ea, metalness: 1, roughness: 0.14 }),
  preto: new THREE.MeshStandardMaterial({ color: 0x1d1f23, metalness: 0.35, roughness: 0.5 }),
  estrutura: new THREE.MeshStandardMaterial({ color: 0xe2e0db, metalness: 0.15, roughness: 0.42 }),
  borracha: new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.82 }),
  estofado: new THREE.MeshPhysicalMaterial({ color: 0x23262b, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5 }),
  destaque: new THREE.MeshStandardMaterial({ color: 0xbfe3f2, roughness: 0.45 }), // recebe a cor do grupo muscular
};

const Y = new THREE.Vector3(0, 1, 0);
const vet = (a) => (a.isVector3 ? a : new THREE.Vector3(...a));
const malha = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
const grupo = (...f) => { const g = new THREE.Group(); f.flat().forEach((x) => x && g.add(x)); return g; };

function cil(r, comp, mat, eixo = 'x', seg = 32) {
  const g = new THREE.CylinderGeometry(r, r, comp, seg);
  if (eixo === 'x') g.rotateZ(Math.PI / 2); else if (eixo === 'z') g.rotateX(Math.PI / 2);
  return malha(g, mat);
}
const em = (o, x, y, z) => { o.position.set(x, y, z); return o; };
export const bloco = (w, h, d, mat, r = 0.012) => malha(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), mat);

/** Tubo entre dois pontos: redondo (r) ou perfil quadrado (lado). */
export function tubo(a, b, r = 0.025, mat = MAT.estrutura, quadrado = false) {
  a = vet(a); b = vet(b);
  const c = a.distanceTo(b);
  const o = quadrado ? bloco(r * 2, c + r * 1.2, r * 2, mat, 0.008) : malha(new THREE.CylinderGeometry(r, r, c, 20), mat);
  o.position.copy(a).add(b).multiplyScalar(0.5);
  const d = b.clone().sub(a).normalize();
  if (quadrado) { // mantém as faces alinhadas ao mundo
    const x = Math.abs(d.x) > 0.95 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    x.addScaledVector(d, -x.dot(d)).normalize();
    o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, d, new THREE.Vector3().crossVectors(x, d)));
  } else o.quaternion.setFromUnitVectors(Y, d);
  return o;
}

/** Anilha torneada (perfil de revolução com aro, rebaixo e cubo). */
function anilha(raio, larg, mat = MAT.borracha) {
  const h = larg / 2, R = raio, p = [];
  const pt = (x, y) => p.push(new THREE.Vector2(x, y));
  pt(0.026, -h * 0.9); pt(0.055, -h * 0.9); pt(0.06, -h * 0.45); pt(R * 0.74, -h * 0.45); pt(R * 0.80, -h); pt(R - 0.008, -h); pt(R, -h + 0.008);
  pt(R, h - 0.008); pt(R - 0.008, h); pt(R * 0.80, h); pt(R * 0.74, h * 0.45); pt(0.06, h * 0.45); pt(0.055, h * 0.9); pt(0.026, h * 0.9);
  const g = new THREE.LatheGeometry(p, 56); g.rotateZ(Math.PI / 2);
  const corpo = malha(g, mat);
  const anel = (x) => { const t = malha(new THREE.TorusGeometry(R * 0.905, 0.0035, 8, 56), MAT.destaque); t.rotation.y = Math.PI / 2; t.position.x = x; return t; };
  const cubo = cil(0.034, larg * 0.96, MAT.aco);
  return grupo(corpo, anel(h), anel(-h), cubo);
}

/** Barra ao longo de X, centrada na origem. `anilhas`: raios de dentro para fora. */
export function barra({ comp = 2.1, anilhas = [0.225, 0.17], curta = false } = {}) {
  const g = new THREE.Group();
  const manga = curta ? 0.17 : 0.40, eixo = comp - manga * 2;
  g.add(cil(0.0140, eixo + 0.02, MAT.aco));
  for (const s of [-1, 1]) {
    g.add(em(cil(curta ? 0.022 : 0.0255, manga, MAT.cromo), s * (eixo / 2 + manga / 2), 0, 0));
    g.add(em(cil(curta ? 0.030 : 0.036, 0.022, MAT.cromo), s * (eixo / 2), 0, 0));
    let x = eixo / 2 + 0.013;
    for (const r of anilhas) {
      const w = curta ? 0.028 : r > 0.2 ? 0.052 : 0.036;
      g.add(em(anilha(r, w), s * (x + w / 2), 0, 0)); x += w + 0.002;
    }
    g.add(em(cil(curta ? 0.032 : 0.038, 0.024, MAT.preto), s * (x + 0.013), 0, 0));
  }
  return g;
}

/** Halter ao longo de X. */
export function halter({ raio = 0.058, cabeca = 0.082 } = {}) {
  const g = grupo(cil(0.0145, 0.15, MAT.cromo));
  for (const s of [-1, 1]) {
    const p = [[0, -cabeca / 2], [raio * 0.78, -cabeca / 2], [raio, -cabeca / 2 + raio * 0.22], [raio, cabeca / 2 - raio * 0.22], [raio * 0.78, cabeca / 2], [0, cabeca / 2]].map((a) => new THREE.Vector2(...a));
    const gg = new THREE.LatheGeometry(p, 8); gg.rotateZ(Math.PI / 2);
    const c = malha(gg.toNonIndexed(), MAT.borracha); c.geometry.computeVertexNormals();
    g.add(em(c, s * (0.066 + cabeca / 2), 0, 0));
    g.add(em(cil(raio * 0.52, 0.003, MAT.destaque), s * (0.067 + cabeca), 0, 0));
  }
  return g;
}

/** Prende uma peça (eixo X) na pegada de uma mão. */
export function prender(peca, pegada) {
  peca.position.copy(pegada.pos);
  peca.quaternion.copy(pegada.q);
}
/** Posiciona uma barra (eixo X) no ponto médio entre as duas pegadas. */
export function prenderNasDuas(peca, pegadas) {
  peca.position.copy(pegadas.E.pos).add(pegadas.D.pos).multiplyScalar(0.5);
  peca.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), pegadas.E.pos.clone().sub(pegadas.D.pos).normalize());
}

/** Banco reto ao longo de Z. `topo` = altura do estofado. */
export function banco({ topo = 0.45, z0 = -0.62, z1 = 0.46, larg = 0.29 } = {}) {
  const c = (z0 + z1) / 2, L = z1 - z0, y = topo - 0.075;
  return grupo(
    em(bloco(larg, 0.075, L, MAT.estofado, 0.03), 0, topo - 0.0375, c),
    em(bloco(larg * 0.8, 0.018, L * 0.92, MAT.preto, 0.006), 0, y - 0.008, c),
    tubo([0, y - 0.045, z0 + 0.1], [0, y - 0.045, z1 - 0.1], 0.028, MAT.estrutura, true),
    [z0 + 0.16, z1 - 0.16].map((z) => [
      tubo([0, y - 0.05, z], [0, 0.04, z], 0.028, MAT.estrutura, true),
      tubo([-0.2, 0.026, z], [0.2, 0.026, z], 0.024, MAT.estrutura, true),
      [-0.215, 0.215].map((x) => em(bloco(0.03, 0.054, 0.056, MAT.borracha, 0.008), x, 0.027, z)),
    ]).flat(2),
  );
}

/** Banco com encosto. `ang` = inclinação do encosto a partir da horizontal. */
export function bancoEncosto({ topo = 0.46, ang = 80, z = 0, encosto = 0.72 } = {}) {
  const a = ang * Math.PI / 180, dir = [0, Math.sin(a), -Math.cos(a)];
  const b0 = [0, topo + 0.01, z - 0.135], c = b0.map((v, i) => v + dir[i] * encosto / 2);
  const enc = em(bloco(0.29, encosto, 0.07, MAT.estofado, 0.03), 0, c[1], c[2] - 0.04);
  enc.rotation.x = -(Math.PI / 2 - a);
  const topoEnc = b0.map((v, i) => v + dir[i] * encosto * 0.62);
  return grupo(enc,
    em(bloco(0.30, 0.075, 0.38, MAT.estofado, 0.03), 0, topo - 0.0375, z + 0.06),
    tubo([0, topo - 0.11, z - 0.38], [0, topo - 0.11, z + 0.2], 0.028, MAT.estrutura, true),
    tubo([0, topo - 0.11, z - 0.36], [0, topoEnc[1], topoEnc[2] - 0.085], 0.022, MAT.estrutura, true),
    [z - 0.33, z + 0.16].map((q) => [
      tubo([0, topo - 0.11, q], [0, 0.04, q], 0.028, MAT.estrutura, true),
      tubo([-0.22, 0.026, q], [0.22, 0.026, q], 0.024, MAT.estrutura, true),
      [-0.235, 0.235].map((x) => em(bloco(0.03, 0.054, 0.056, MAT.borracha, 0.008), x, 0.027, q)),
    ]).flat(2),
  );
}

/** Montantes com ganchos para apoiar a barra. */
export function montantes({ x = 0.52, z = -0.5, alt = 1.12, gancho = 0.98, frente = 1 } = {}) {
  return grupo([-1, 1].map((s) => [
    tubo([s * x, 0.02, z], [s * x, alt, z], 0.03, MAT.estrutura, true),
    tubo([s * x, 0.026, z - 0.24], [s * x, 0.026, z + 0.24], 0.026, MAT.estrutura, true),
    em(bloco(0.05, 0.03, 0.10, MAT.preto, 0.006), s * x, gancho - 0.03, z + frente * 0.065),
    em(bloco(0.05, 0.075, 0.016, MAT.preto, 0.006), s * x, gancho - 0.005, z + frente * 0.112),
    em(bloco(0.064, 0.02, 0.064, MAT.destaque, 0.006), s * x, alt + 0.012, z),
  ]).flat(), tubo([-x, 0.18, z], [x, 0.18, z], 0.024, MAT.estrutura, true));
}

/** Pórtico para barra fixa. */
export function portico({ alt = 2.32, x = 0.68 } = {}) {
  return grupo(
    cilEntre([-x, alt, 0], [x, alt, 0], 0.0155, MAT.aco),
    [-1, 1].map((s) => [
      tubo([s * x, 0.02, 0], [s * x, alt + 0.07, 0], 0.034, MAT.estrutura, true),
      tubo([s * x, 0.03, -0.42], [s * x, 0.03, 0.42], 0.03, MAT.estrutura, true),
      tubo([s * x, 0.05, -0.36], [s * x, 0.55, -0.03], 0.02, MAT.estrutura, true),
      tubo([s * x, 0.05, 0.36], [s * x, 0.55, 0.03], 0.02, MAT.estrutura, true),
      em(bloco(0.075, 0.022, 0.075, MAT.destaque, 0.006), s * x, alt + 0.10, 0),
    ]).flat(),
  );
}
const cilEntre = (a, b, r, m) => tubo(a, b, r, m, false);

/** Cabo que liga dois pontos e pode ser atualizado a cada quadro. */
export function cabo(r = 0.0045) {
  const m = malha(new THREE.CylinderGeometry(r, r, 1, 10), MAT.preto);
  m.ligar = (a, b) => {
    a = vet(a); b = vet(b); const d = b.clone().sub(a), l = d.length();
    m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(1, l, 1);
    m.quaternion.setFromUnitVectors(Y, d.divideScalar(l || 1));
  };
  return m;
}

function roldana(r = 0.055) {
  const p = [[0.008, -0.013], [r, -0.013], [r - 0.010, 0], [r, 0.013], [0.008, 0.013]].map((a) => new THREE.Vector2(...a));
  const g = new THREE.LatheGeometry(p, 40); g.rotateZ(Math.PI / 2);
  return grupo(malha(g, MAT.preto), cil(0.014, 0.05, MAT.cromo));
}

/** Torre de cabo com pilha de pesos que sobe junto com a carga. */
export function torreCabo({ z = 0.86, saida = [0, 2.16, 0.24], placas = 11, erguidas = 5 } = {}) {
  const g = new THREE.Group(), alt = saida[1] + 0.09, x = 0.20;
  g.add(
    tubo([-x, 0.02, z], [-x, alt, z], 0.03, MAT.estrutura, true), tubo([x, 0.02, z], [x, alt, z], 0.03, MAT.estrutura, true),
    tubo([-x, alt, z], [x, alt, z], 0.03, MAT.estrutura, true), tubo([0, alt, z], [0, alt, saida[2] - 0.06], 0.03, MAT.estrutura, true),
    em(bloco(0.52, 0.06, 0.34, MAT.preto, 0.012), 0, 0.03, z),
    cilEntre([-0.075, 0.05, z], [-0.075, alt, z], 0.009, MAT.cromo), cilEntre([0.075, 0.05, z], [0.075, alt, z], 0.009, MAT.cromo),
    em(roldana(), 0, saida[1], saida[2] + 0.055), em(roldana(), 0, alt - 0.09, z - 0.045),
  );
  const h = 0.040, base = 0.075, movel = new THREE.Group();
  for (let i = 0; i < placas; i++) {
    const p = bloco(0.30, h - 0.004, 0.11, i === placas - erguidas ? MAT.destaque : MAT.preto, 0.005);
    p.position.set(0, base + h * (i + 0.5), z);
    (i >= placas - erguidas ? movel : g).add(p);
  }
  g.add(movel);
  const topo = base + h * placas;
  const c1 = cabo(), c2 = cabo(), c3 = cabo(); g.add(c1, c2, c3);
  c2.ligar([0, saida[1] + 0.055, saida[2] + 0.055], [0, alt - 0.035, z - 0.045]);
  const p0 = new THREE.Vector3(saida[0], saida[1], saida[2]);
  /** `repouso`: distância do cabo quando a pilha está apoiada. */
  g.atualizar = (ponto, repouso) => {
    c1.ligar(p0, ponto);
    const s = Math.max(0.004, p0.distanceTo(ponto) - repouso);
    movel.position.y = s;
    c3.ligar([0, alt - 0.09, z], [0, topo + s, z]);
  };
  return g;
}

/** Barra de puxada: tubo com pontas caídas. */
export function barraPuxada({ meia = 0.48, queda = 0.0 } = {}) {
  return grupo(cil(0.0140, meia * 2, MAT.aco),
    [-1, 1].map((s) => em(cil(0.0175, 0.16, MAT.borracha), s * (meia - 0.075), queda, 0)),
    em(bloco(0.03, 0.05, 0.03, MAT.cromo, 0.006), 0, 0.03, 0));
}

/** Assento da puxada com rolos para as coxas. */
export function assentoPuxada({ topo = 0.48, z = 0, rolos = 0.665 } = {}) {
  return grupo(
    em(bloco(0.34, 0.075, 0.36, MAT.estofado, 0.03), 0, topo - 0.0375, z),
    tubo([0, topo - 0.08, z], [0, 0.03, z], 0.032, MAT.estrutura, true),
    tubo([0, 0.03, z - 0.2], [0, 0.03, 0.86], 0.032, MAT.estrutura, true),
    tubo([0, 0.03, z + 0.56], [0, rolos, z + 0.56], 0.028, MAT.estrutura, true),
    tubo([0, rolos, z + 0.56], [0, rolos, z + 0.30], 0.024, MAT.estrutura, true),
    [-1, 1].map((s) => em(cil(0.052, 0.17, MAT.estofado), s * 0.115, rolos, z + 0.30)),
    em(cil(0.012, 0.42, MAT.cromo), 0, rolos, z + 0.30),
  );
}

/** Cadeira extensora: braço gira no eixo do joelho. */
export function cadeiraExtensora({ topo = 0.56, joelho = [0, 0.60, 0.42], perna = 0.36 } = {}) {
  const [, jy, jz] = joelho;
  const g = grupo(
    em(bloco(0.40, 0.085, 0.46, MAT.estofado, 0.03), 0, topo - 0.0425, 0.125),
    tubo([0, topo - 0.11, -0.30], [0, topo - 0.11, 0.30], 0.032, MAT.estrutura, true),
    [-0.26, 0.24].map((z) => [tubo([0, topo - 0.11, z], [0, 0.03, z], 0.032, MAT.estrutura, true), tubo([-0.27, 0.03, z], [0.27, 0.03, z], 0.03, MAT.estrutura, true)]).flat(),
    [-1, 1].map((s) => [cilEntre([s * 0.255, topo - 0.10, 0.02], [s * 0.255, topo + 0.03, 0.02], 0.014, MAT.aco), em(cil(0.0165, 0.13, MAT.borracha, 'z'), s * 0.255, topo + 0.04, 0.03), tubo([0, topo - 0.11, 0.02], [s * 0.255, topo - 0.10, 0.02], 0.016, MAT.estrutura, true)]).flat(),
  );
  const enc = em(bloco(0.36, 0.62, 0.08, MAT.estofado, 0.035), 0, topo + 0.36, -0.245); enc.rotation.x = -0.21; g.add(enc);
  g.add(tubo([0, topo - 0.11, -0.28], [0, topo + 0.42, -0.36], 0.026, MAT.estrutura, true));
  const braco = new THREE.Group(); braco.position.set(0, jy, jz);
  for (const s of [-1, 1]) braco.add(em(cil(0.045, 0.03, MAT.destaque), s * 0.235, 0, 0), tubo([s * 0.235, 0, 0], [s * 0.235, -perna, 0.095], 0.016, MAT.estrutura, true), tubo([s * 0.235, 0, 0], [s * 0.235, topo - 0.11 - jy, -0.14], 0.016, MAT.estrutura, true));
  braco.add(em(cil(0.012, 0.47, MAT.cromo), 0, -perna, 0.095), em(cil(0.045, 0.40, MAT.estofado), 0, -perna, 0.095));
  g.add(braco); g.braco = braco;
  return g;
}

/** Leg press 45°. `origem` = ponto da plataforma com carrinho em s=0; o carrinho desliza na direção 45°. */
export function legPress({ quadril = [0, 0.42, 0], recuo = 0.10, angEnc = 40 } = {}) {
  const P = [0, Math.SQRT1_2, Math.SQRT1_2], F = [0, Math.SQRT1_2, -Math.SQRT1_2];
  const pt = (s, f, x = 0) => [x, quadril[1] + P[1] * s + F[1] * f, quadril[2] + P[2] * s + F[2] * f];
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    g.add(tubo(pt(0.18, -0.30, s * 0.33), pt(1.28, -0.30, s * 0.33), 0.026, MAT.estrutura, true));
    const topo = pt(1.24, -0.30, s * 0.33), pe = pt(0.22, -0.30, s * 0.33);
    g.add(tubo(topo, [s * 0.33, 0.03, topo[2]], 0.028, MAT.estrutura, true));
    g.add(tubo([s * 0.33, 0.03, topo[2]], [s * 0.33, 0.03, quadril[2] - 0.72], 0.028, MAT.estrutura, true));
    if (pe[1] > 0.08) g.add(tubo(pe, [s * 0.33, 0.03, pe[2]], 0.024, MAT.estrutura, true));
    g.add(tubo([s * 0.33, 0.03, quadril[2] - 0.02], [s * 0.27, quadril[1] - 0.10, quadril[2] - 0.02], 0.018, MAT.estrutura, true));
    const punho = em(cil(0.017, 0.13, MAT.borracha, 'z'), s * 0.275, quadril[1] - 0.075, quadril[2]); punho.rotation.x = -0.6435; g.add(punho);
  }
  g.add(tubo([-0.33, 0.03, quadril[2] - 0.72], [0.33, 0.03, quadril[2] - 0.72], 0.028, MAT.estrutura, true));
  const ass = em(bloco(0.40, 0.08, 0.34, MAT.estofado, 0.03), 0, quadril[1] - recuo - 0.050, quadril[2] + 0.02); ass.rotation.x = -0.14; g.add(ass);
  const a = angEnc * Math.PI / 180, L = 0.78, bx = [0, quadril[1] - recuo - 0.02, quadril[2] - 0.12];
  const enc = em(bloco(0.38, 0.08, L, MAT.estofado, 0.035), 0, bx[1] + Math.sin(a) * L / 2 - 0.035, bx[2] - Math.cos(a) * L / 2 - 0.02); enc.rotation.x = a; g.add(enc);
  g.add(tubo([0, 0.03, bx[2] - Math.cos(a) * L * 0.75], [0, bx[1] + Math.sin(a) * L * 0.75 - 0.08, bx[2] - Math.cos(a) * L * 0.75], 0.026, MAT.estrutura, true));
  g.add(tubo([0, 0.10, quadril[2] - 0.02], [0, quadril[1] - recuo - 0.09, quadril[2] - 0.02], 0.03, MAT.estrutura, true), tubo([-0.33, 0.06, quadril[2] - 0.02], [0.33, 0.06, quadril[2] - 0.02], 0.026, MAT.estrutura, true));
  // carrinho no sistema local: Z = direção de empurrar, Y = para cima ao longo da plataforma
  const car = new THREE.Group();
  car.add(em(bloco(0.60, 0.52, 0.03, MAT.preto, 0.01), 0, 0.05, 0.016));
  for (let i = -2; i <= 2; i++) car.add(em(bloco(0.52, 0.010, 0.006, MAT.destaque, 0.002), 0, 0.05 + i * 0.09, -0.001));
  for (const s of [-1, 1]) {
    car.add(tubo([s * 0.24, 0.05, 0.03], [s * 0.33, -0.26, 0.16], 0.02, MAT.estrutura, true), em(bloco(0.07, 0.07, 0.24, MAT.preto, 0.012), s * 0.33, -0.27, 0.13));
    car.add(em(cil(0.024, 0.24, MAT.cromo), s * 0.42, -0.02, 0.27), tubo([s * 0.26, -0.02, 0.03], [s * 0.30, -0.02, 0.27], 0.022, MAT.estrutura, true));
    [0.2, 0.2].forEach((r, i) => car.add(em(anilha(r, 0.05), s * (0.365 + i * 0.053), -0.02, 0.27)));
  }
  car.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), vet(F), vet(P)));
  g.add(car);
  g.deslizar = (s) => car.position.set(...pt(s, 0));
  g.ponto = pt; g.P = P; g.F = F;
  return g;
}

export function degrau({ alt = 0.12, z = 0.10, prof = 0.34, larg = 0.62 } = {}) {
  return grupo(em(bloco(larg, alt - 0.02, prof, MAT.preto, 0.015), 0, (alt - 0.02) / 2, z), em(bloco(larg - 0.01, 0.022, prof - 0.01, MAT.borracha, 0.008), 0, alt - 0.011, z),
    em(bloco(larg - 0.004, 0.014, 0.004, MAT.destaque, 0.001), 0, alt * 0.5, z - prof / 2 - 0.001));
}

export function colchonete({ comp = 1.85, larg = 0.66, z = 0 } = {}) {
  return grupo(em(bloco(larg, 0.024, comp, MAT.estofado, 0.011), 0, 0.012, z), [-1, 1].map((s) => em(bloco(larg - 0.03, 0.0015, 0.018, MAT.destaque, 0.0005), 0, 0.0245, z + s * (comp / 2 - 0.06))));
}

/** Banco atravessado (elevação pélvica). */
export function bancoTransversal({ topo = 0.42, z = -0.5 } = {}) {
  const b = banco({ topo, z0: -0.52, z1: 0.52, larg: 0.32 }); b.rotation.y = Math.PI / 2; b.position.z = z;
  return grupo(b);
}

export function almofadaBarra() { return grupo(cil(0.042, 0.36, MAT.estofado)); }

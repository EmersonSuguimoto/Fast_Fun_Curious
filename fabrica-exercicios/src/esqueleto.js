// Esqueleto do manequim: recebe uma pose (alvos de mãos/pés ou ângulos) e devolve a
// transformação de cada osso. Só matemática — roda igual no navegador e no Node.
import { Vector3, Quaternion, Matrix4, Euler } from 'three';
import { L_BRACO, L_ANTE, PEGADA, criarCorpo } from './corpo.js';

const G = Math.PI / 180;
const v3 = (a) => (a.isVector3 ? a.clone() : new Vector3(a[0], a[1], a[2]));
const esp = (a) => [-a[0], a[1], a[2]];
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const eixo = (e, ang) => new Quaternion().setFromAxisAngle(e, ang);
const limita = (v, a, b) => Math.max(a, Math.min(b, v));
export const suave = (a, b, v) => { const t = limita((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Remove de `v` o componente ao longo de `d` e normaliza. */
function perp(v, d) {
  const r = v.clone().addScaledVector(d, -v.dot(d));
  if (r.lengthSq() < 1e-8) { r.copy(Math.abs(d.y) < 0.9 ? Y : Z); r.addScaledVector(d, -r.dot(d)); }
  return r.normalize();
}
/** Quaternion cujo Y aponta para `d` e cujo Z aponta (aprox.) para `f`. */
function base(d, f) {
  const y = d.clone().normalize(), z = perp(f, y), x = new Vector3().crossVectors(y, z);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
}

const LADOS = ['E', 'D'];
const N_TORCAO = 5;

/** Pivôs de repouso de todos os ossos. */
const pivos = (J) => {
  const r = { pelve: J.pelve, lombar: J.lombar, torax: J.torax, pescoco: J.pescoco, cabeca: J.cabeca };
  for (const l of LADOS) {
    const m = l === 'E' ? (a) => a : esp;
    r['clav' + l] = m(J.clav); r['om' + l] = m(J.ombro);
    for (let i = 0; i < 3; i++) r['b' + i + l] = m(J.ombro);
    r['cot' + l] = m(J.cotovelo);
    for (let i = 0; i < N_TORCAO; i++) r['a' + i + l] = m(J.cotovelo);
    r['mao' + l] = m(J.punho);
    r['qua' + l] = m(J.quadril);
    for (let i = 0; i < 3; i++) r['c' + i + l] = m(J.quadril);
    r['joe' + l] = m(J.joelho); r['p' + l] = m(J.joelho);
    r['pe' + l] = m(J.tornozelo); r['dedos' + l] = m([J.bola[0], 0.012, J.bola[2] - 0.006]);
  }
  return r;
};
export const OSSOS = Object.keys(pivos(criarCorpo('homem').J));

const dist = (a, b) => v3(a).distanceTo(v3(b));
/** IK de dois ossos: posição do meio (cotovelo/joelho) dado o polo. */
function ik(A, C, l1, l2, polo) {
  const u = C.clone().sub(A);
  const D0 = u.length(), max = l1 + l2 - 0.0015, min = Math.abs(l1 - l2) + 0.02;
  const D = limita(D0, min, max);
  u.divideScalar(D0 || 1);
  const p = perp(polo, u);
  const cos = limita((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1);
  const M = A.clone().addScaledVector(u, l1 * cos).addScaledVector(p, l1 * Math.sqrt(1 - cos * cos));
  const fim = A.clone().addScaledVector(u, D);
  return { meio: M, fim, p, u, falta: Math.max(0, D0 - max) };
}

/** Separa a torção em torno de `d` entre duas orientações. */
function anguloTorcao(qDe, qPara, d) {
  const q = qPara.clone().multiply(qDe.clone().invert());
  let a = 2 * Math.atan2(q.x * d.x + q.y * d.y + q.z * d.z, q.w);
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

// ---------------------------------------------------------------- pesos de pele
const TENDA = (t, n) => { // distribui t∈[0,1] entre n ossos encadeados
  const x = limita(t, 0, 1) * (n - 1), i = Math.min(n - 2, Math.floor(x)), f = x - i;
  return [[i, 1 - f], [i + 1, f]];
};

const criados = {};
/**
 * Esqueleto de um modelo de manequim (`homem` ou `mulher`).
 * Devolve { corpo, J, REPOUSO, resolverPose, pesosPele }.
 */
export function criarEsqueleto(modelo = 'homem') { return criados[modelo] ??= montar(criarCorpo(modelo)); }

function montar(corpo) {
  const J = corpo.J, REPOUSO = pivos(J);
  const L_COXA = dist(J.quadril, J.joelho), L_PERNA = dist(J.joelho, J.tornozelo);

  const REP = {};
  for (const l of LADOS) {
    const m = l === 'E' ? (a) => v3(a) : (a) => v3(esp(a));
    const dB = m(J.dirBraco);
    const dC = m(J.joelho).sub(m(J.quadril)).normalize(), dP = m(J.tornozelo).sub(m(J.joelho)).normalize();
    REP[l] = { dB, dC, dP, qB: base(dB, Z).invert(), qC: base(dC, Z).invert(), qP: base(dP, Z).invert() };
  }

  /**
   * Resolve uma pose. Campos aceitos (graus e metros, coordenadas de mundo salvo `ref`):
   *  quadril: { pos:[x,y,z], rot:[rx,ry,rz] }
   *  coluna:  { lombar, torax, lado, giro }          flexão positiva = curvar para a frente
   *  cabeca:  { flex, giro }
   *  ombros:  { elev, protr }                        ajuste extra das escápulas
   *  maos:    { E:{ alvo, polegar, polo, dir?, punho?, ref?, aberta? }, D? }   -> IK
   *  bracos:  { E:{ dir, flex, cotovelo, giro|polegar, punho?, ref? }, D? }    -> ângulos
   *  pes:     { E:{ bola, yaw?, calc?, frente?, cima?, polo? }, D? }           -> IK
   *  pernas:  { E:{ dir, frente, joelho, tornozelo }, D? }                     -> ângulos
   * Sem o lado D, o lado E é espelhado.
   */
  function resolverPose(pose) {
    const o = {}, avisos = [], pegadas = {}, angulos = {};
    const deg = (v = 0) => v * G;
    const ponto = (osso, p) => v3(p).sub(v3(REPOUSO[osso])).applyQuaternion(o[osso].q).add(o[osso].p);
    const filho = (nome, pai, q) => { o[nome] = { p: ponto(pai, REPOUSO[nome]), q }; };

    // ---- tronco
    const qr = pose.quadril?.rot ?? [0, 0, 0], col = pose.coluna ?? {}, cab = pose.cabeca ?? {};
    o.pelve = { p: v3(pose.quadril?.pos ?? J.pelve), q: new Quaternion().setFromEuler(new Euler(deg(qr[0]), deg(qr[1]), deg(qr[2]), 'YXZ')) };
    const flexao = (rx, ry = 0, rz = 0) => new Quaternion().setFromEuler(new Euler(deg(rx), deg(ry), deg(rz), 'YXZ'));
    filho('lombar', 'pelve', o.pelve.q.clone().multiply(flexao(col.lombar, (col.giro ?? 0) * 0.35, (col.lado ?? 0) * 0.5)));
    filho('torax', 'lombar', o.lombar.q.clone().multiply(flexao(col.torax, (col.giro ?? 0) * 0.65, (col.lado ?? 0) * 0.5)));
    filho('pescoco', 'torax', o.torax.q.clone().multiply(flexao((cab.flex ?? 0) * 0.45, (cab.giro ?? 0) * 0.4)));
    filho('cabeca', 'pescoco', o.pescoco.q.clone().multiply(flexao((cab.flex ?? 0) * 0.55, (cab.giro ?? 0) * 0.6)));

    const espelhaSpec = (s) => {
      if (!s) return s;
      const r = { ...s };
      for (const k of ['alvo', 'polegar', 'polo', 'dir', 'flex', 'bola', 'frente', 'cima', 'palma']) if (Array.isArray(s[k])) r[k] = esp(s[k]);
      if (s.yaw) r.yaw = -s.yaw;
      return r;
    };
    const doLado = (grupo, l) => pose[grupo]?.[l] ?? (l === 'D' ? espelhaSpec(pose[grupo]?.E) : undefined);

    for (const l of LADOS) {
      const sg = l === 'E' ? 1 : -1, R = REP[l];
      // ---- braço
      const mao = doLado('maos', l);
      const bra = mao ? null : (doLado('bracos', l) ?? { dir: [0.12 * sg, -1, 0.02], flex: [0, 0, 1], cotovelo: 12, giro: 80 });
      const spec = mao ?? bra;
      const refQ = spec.ref ? o[spec.ref].q : null;
      const vet = (a) => { const r = v3(a).normalize(); return refQ ? r.applyQuaternion(refQ) : r; };
      const omb = pose.ombros ?? {};

      const clavicula = (dirMundo) => {
        const d = dirMundo.clone().applyQuaternion(o.torax.q.clone().invert());
        const abd = Math.acos(limita(-d.y, -1, 1)) / G;
        const elev = (abd > 65 ? (abd - 65) * 0.26 : (abd - 65) * 0.10) + (omb.elev ?? 0);
        const protr = d.z * (d.z > 0 ? 13 : 17) + (omb.protr ?? 0);
        const q = new Quaternion().setFromEuler(new Euler(0, -sg * protr * G, sg * elev * G, 'YXZ'));
        o['clav' + l] = { p: ponto('torax', REPOUSO['clav' + l]), q: o.torax.q.clone().multiply(q) };
        return ponto('clav' + l, REPOUSO['om' + l]);
      };

      let S, E, W, d1, f1, d2, f2, qMao;
      const montaMao = (h, xh) => { // Y = h, X = xh (já perpendicular)
        const n = new Vector3().crossVectors(xh, h);
        return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(xh, h, n));
      };
      if (mao) {
        const alvo = mao.ref ? ponto(mao.ref, mao.alvo) : v3(mao.alvo);
        const polo = vet(mao.polo ?? [0.3 * sg, -1, -0.2]);
        S = clavicula(alvo.clone().sub(ponto('torax', REPOUSO['om' + l])).normalize());
        const xh0 = vet(mao.polegar ?? [0, 0, 1]).multiplyScalar(-sg);
        let h = mao.dir ? perp(vet(mao.dir), xh0) : perp(alvo.clone().sub(S), xh0);
        const loc = mao.aberta ? new Vector3(0, 0.075, 0.014) : v3(PEGADA);
        let r;
        for (let it = 0; it < 7; it++) {
          const q = montaMao(h, xh0);
          W = alvo.clone().sub(loc.clone().applyQuaternion(q));
          r = ik(S, W, L_BRACO, L_ANTE, polo);
          d1 = r.meio.clone().sub(S).normalize(); d2 = r.fim.clone().sub(r.meio).normalize();
          S = clavicula(d1);
          if (!mao.dir) h = perp(d2, xh0).applyAxisAngle(xh0, deg(mao.punho ?? 0));
          qMao = montaMao(h, xh0);
        }
        W = alvo.clone().sub(loc.clone().applyQuaternion(qMao));
        r = ik(S, W, L_BRACO, L_ANTE, polo);
        E = r.meio; d1 = E.clone().sub(S).normalize(); d2 = r.fim.clone().sub(E).normalize();
        W = r.fim;
        const a = new Vector3().crossVectors(r.p, r.u).normalize();
        f1 = new Vector3().crossVectors(a, d1); f2 = new Vector3().crossVectors(a, d2);
        if (r.falta > 0.004) avisos.push(`mão ${l} não alcança o alvo por ${(r.falta * 100).toFixed(1)} cm`);
      } else {
        d1 = vet(bra.dir); f1 = perp(vet(bra.flex ?? [0, 0, 1]), d1);
        S = clavicula(d1);
        const a = new Vector3().crossVectors(d1, f1), c = deg(bra.cotovelo ?? 10);
        d2 = d1.clone().multiplyScalar(Math.cos(c)).addScaledVector(f1, Math.sin(c));
        f2 = new Vector3().crossVectors(a, d2);
        E = S.clone().addScaledVector(d1, L_BRACO); W = E.clone().addScaledVector(d2, L_ANTE);
        if (bra.polegar) {
          const xh = perp(vet(bra.polegar).multiplyScalar(-sg), d2);
          qMao = montaMao(d2.clone().applyAxisAngle(xh, deg(bra.punho ?? 0)), xh);
        } else {
          qMao = eixo(d2, sg * deg(bra.giro ?? 80)).multiply(base(d2, f2));
          if (bra.punho) qMao.multiply(eixo(X, deg(bra.punho)));
        }
      }
      const refBraco = o.torax.q;
      const qSw = new Quaternion().setFromUnitVectors(R.dB.clone().applyQuaternion(refBraco), d1).multiply(refBraco);
      const qCh = base(d1, f1).multiply(R.qB);
      const t1 = anguloTorcao(qSw, qCh, d1);
      o['om' + l] = { p: S.clone(), q: o['clav' + l].q.clone().slerp(eixo(d1, t1 * 0.12).multiply(qSw), 0.5) };
      for (let i = 0; i < 3; i++) o['b' + i + l] = { p: S.clone(), q: eixo(d1, t1 * [0.15, 0.55, 1][i]).multiply(qSw) };
      const qAn = base(d2, f2).multiply(R.qB);
      o['cot' + l] = { p: E.clone(), q: qCh.clone().slerp(qAn, 0.5) };
      let t2 = anguloTorcao(base(d2, f2), qMao, d2) * sg;
      if (t2 < -80 * G) t2 += 2 * Math.PI;
      for (let i = 0; i < N_TORCAO; i++) o['a' + i + l] = { p: E.clone(), q: eixo(d2, sg * t2 * (i / (N_TORCAO - 1))).multiply(qAn) };
      o['mao' + l] = { p: W.clone(), q: qMao.clone().multiply(R.qB) };
      const loc = v3(PEGADA).applyQuaternion(qMao);
      pegadas[l] = {
        punho: W.clone(), q: qMao, pos: W.clone().add(loc),
        eixo: X.clone().applyQuaternion(qMao).multiplyScalar(-sg), aberta: !!spec.aberta,
      };
      const dobra = Math.acos(limita(d1.dot(d2), -1, 1)) / G;
      const hy = Y.clone().applyQuaternion(qMao), quebra = Math.acos(limita(hy.dot(d2), -1, 1)) / G;
      angulos['cotovelo' + l] = dobra; angulos['pronacao' + l] = t2 / G; angulos['punho' + l] = quebra;
      if (dobra > 152) avisos.push(`cotovelo ${l} dobrado demais (${dobra.toFixed(0)}°)`);
      if (t2 / G > 195 || t2 / G < -35) avisos.push(`antebraço ${l} torcido além do natural (${(t2 / G).toFixed(0)}°)`);
      if (quebra > (spec.aberta ? 95 : 48)) avisos.push(`punho ${l} quebrado demais (${quebra.toFixed(0)}°)`);

      // ---- perna
      const pe = doLado('pes', l);
      const per = pe ? null : (doLado('pernas', l) ?? { dir: [0.03 * sg, -1, 0], frente: [0, 0, 1], joelho: 3, tornozelo: 0 });
      const H = ponto('pelve', REPOUSO['qua' + l]);
      let K, A, e1, g1, e2, g2, qPe, qDe;
      if (pe) {
        const yaw = eixo(Y, deg(pe.yaw ?? 8 * sg));
        const F = pe.frente ? v3(pe.frente).normalize() : Z.clone().applyQuaternion(yaw);
        const U = perp(v3(pe.cima ?? [0, 1, 0]), F);
        const plano = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(U, F), U, F));
        qPe = plano.clone().multiply(eixo(X, deg(pe.calc ?? 0))); qDe = plano;
        const bola = l === 'E' ? v3(J.bola) : v3(esp(J.bola));
        A = v3(pe.bola).add(v3(REPOUSO['pe' + l]).sub(bola).applyQuaternion(qPe));
        const r = ik(H, A, L_COXA, L_PERNA, pe.polo ? v3(pe.polo) : F);
        K = r.meio; A = r.fim;
        e1 = K.clone().sub(H).normalize(); e2 = A.clone().sub(K).normalize();
        const a = new Vector3().crossVectors(r.u, r.p).normalize();
        g1 = new Vector3().crossVectors(a, e1); g2 = new Vector3().crossVectors(a, e2);
        if (r.falta > 0.004) avisos.push(`pé ${l} não alcança o alvo por ${(r.falta * 100).toFixed(1)} cm`);
      } else {
        e1 = v3(per.dir).normalize(); g1 = perp(v3(per.frente ?? [0, 0, 1]), e1);
        const a = new Vector3().crossVectors(e1, g1), c = deg(per.joelho ?? 0);
        e2 = e1.clone().multiplyScalar(Math.cos(c)).addScaledVector(g1, -Math.sin(c));
        g2 = new Vector3().crossVectors(a, e2);
        K = H.clone().addScaledVector(e1, L_COXA); A = K.clone().addScaledVector(e2, L_PERNA);
        qPe = base(e2, g2).multiply(R.qP).multiply(eixo(X, deg(per.tornozelo ?? 0)));
        qDe = qPe.clone().multiply(eixo(X, deg(per.dedos ?? 0)));
      }
      const qSc = new Quaternion().setFromUnitVectors(R.dC.clone().applyQuaternion(o.pelve.q), e1).multiply(o.pelve.q);
      const qCo = base(e1, g1).multiply(R.qC), t3 = anguloTorcao(qSc, qCo, e1);
      o['qua' + l] = { p: H.clone(), q: o.pelve.q.clone().slerp(qSc, 0.5) };
      for (let i = 0; i < 3; i++) o['c' + i + l] = { p: H.clone(), q: eixo(e1, t3 * [0.1, 0.55, 1][i]).multiply(qSc) };
      const qPr = base(e2, g2).multiply(R.qP);
      o['joe' + l] = { p: K.clone(), q: qCo.clone().slerp(qPr, 0.5) };
      o['p' + l] = { p: K.clone(), q: qPr };
      o['pe' + l] = { p: A.clone(), q: qPe };
      o['dedos' + l] = { p: ponto('pe' + l, REPOUSO['dedos' + l]), q: qDe };
      angulos['joelho' + l] = Math.acos(limita(e1.dot(e2), -1, 1)) / G;
      const tn = 90 - Math.acos(limita(e2.dot(Z.clone().applyQuaternion(qPe)), -1, 1)) / G;
      angulos['tornozelo' + l] = tn;
      if (angulos['joelho' + l] > 150) avisos.push(`joelho ${l} dobrado demais (${angulos['joelho' + l].toFixed(0)}°)`);
      if (tn > 62 || tn < -42) avisos.push(`tornozelo ${l} fora do natural (${tn.toFixed(0)}°)`);
      if (Math.abs(t3 / G) > 75) avisos.push(`quadril ${l} girado demais (${(t3 / G).toFixed(0)}°)`);
    }
    return { ossos: o, pegadas, avisos, angulos, ponto };
  }

  /** Pesos dos ossos para um ponto do corpo em repouso. Retorna até 4 pares [osso, peso]. */
  function pesosPele(x, y, z) {
    const w = {};
    const soma = (n, v) => { if (v > 1e-4) w[n] = (w[n] ?? 0) + v; };
    const lado = x >= 0 ? 'E' : 'D', ax = Math.abs(x);
    const tronco = (peso, comClav) => {
      if (peso <= 0) return;
      const cab = suave(1.562, 1.612, y + 0.5 * z), pes = suave(1.485, 1.555, y + 0.3 * z) * (1 - cab);
      let r = peso * (1 - cab - pes);
      soma('cabeca', peso * cab); soma('pescoco', peso * pes);
      if (comClav) { const c = suave(0.035, 0.150, ax) * suave(1.32, 1.44, y); soma('clav' + lado, r * c); r *= 1 - c; }
      const tor = suave(1.10, 1.28, y), pel = 1 - suave(0.97, 1.11, y);
      soma('torax', r * tor); soma('pelve', r * pel); soma('lombar', r * Math.max(0, 1 - tor - pel));
    };
    if (y > 1.05) {
      const d = J.dirBraco;
      const s2 = (ax - J.ombro[0]) * 0.97 + (y - J.ombro[1]) * 0.22;
      const A = suave(-0.075, 0.095, s2) * (1 - suave(1.515, 1.565, y)); // cabeça e pescoço nunca seguem o ombro
      tronco(Math.max(0, 1 - 2 * A), true);
      soma('om' + lado, 1 - Math.abs(2 * A - 1));
      const braco = Math.max(0, 2 * A - 1);
      if (braco > 0) {
        const s = (ax - J.ombro[0]) * d[0] + (y - J.ombro[1]) * d[1];
        const C = suave(-0.05, 0.05, s - L_BRACO);
        for (const [i, f] of TENDA((s / L_BRACO - 0.22) / 0.62, 3)) soma('b' + i + lado, braco * f * Math.max(0, 1 - 2 * C));
        soma('cot' + lado, braco * (1 - Math.abs(2 * C - 1)));
        for (const [i, f] of TENDA((s - L_BRACO - 0.04) / (L_ANTE - 0.06), N_TORCAO)) soma('a' + i + lado, braco * f * Math.max(0, 2 * C - 1) * (1 - suave(-0.022, 0.012, s - L_BRACO - L_ANTE)));
      soma('mao' + lado, braco * suave(-0.022, 0.012, s - L_BRACO - L_ANTE));
      }
    } else {
      const part = suave(-0.022, 0.022, x);
      for (const [l, p] of [['E', part], ['D', 1 - part]]) {
        if (p <= 0) continue;
        const lx = l === 'E' ? x : -x;
        const s = ((lx - J.quadril[0]) * 0.42 - (y - J.quadril[1])) / 1.085;
        const B = suave(-0.095, 0.095, s);
        tronco(p * Math.max(0, 1 - 2 * B), false);
        soma('qua' + l, p * (1 - Math.abs(2 * B - 1)));
        const c = p * Math.max(0, 2 * B - 1);
        if (c > 0) {
          const C = suave(-0.062, 0.062, J.joelho[1] - y);
          for (const [i, f] of TENDA(((J.quadril[1] - y) / L_COXA - 0.25) / 0.6, 3)) soma('c' + i + l, c * f * Math.max(0, 1 - 2 * C));
          soma('joe' + l, c * (1 - Math.abs(2 * C - 1)));
          const T = 1 - suave(0.065, 0.115, y);
          soma('p' + l, c * Math.max(0, 2 * C - 1) * (1 - T)); soma('pe' + l, c * Math.max(0, 2 * C - 1) * T);
        }
      }
    }
    const l = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const t = l.reduce((s, e) => s + e[1], 0) || 1;
    return l.map(([n, v]) => [n, v / t]);
  }

  return { corpo, J, REPOUSO, resolverPose, pesosPele };
}

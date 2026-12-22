// Subdivisão de Catmull-Clark: arredonda a malha de quadriláteros sem perder a forma.
// Só depende da topologia; o mesmo plano serve para posições, pesos e mapas dos dois modelos.

/** faces: Uint32Array com 4 índices por face (triângulo = último repetido). nv = nº de vértices. */
export function planejarSubdivisao(faces, nv) {
  const nf = faces.length / 4, arestas = new Map(), aV = [], aF = [];
  const lado = new Uint32Array(nf * 4), tri = new Uint8Array(nf);
  for (let f = 0; f < nf; f++) {
    tri[f] = faces[f * 4 + 3] === faces[f * 4 + 2] ? 1 : 0;
    const n = 4 - tri[f];
    for (let k = 0; k < n; k++) {
      const a = faces[f * 4 + k], b = faces[f * 4 + (k + 1) % n], ch = a < b ? a * nv + b : b * nv + a;
      let e = arestas.get(ch);
      if (e === undefined) { e = aV.length / 2; arestas.set(ch, e); aV.push(a, b); aF.push(f, -1); } else aF[e * 2 + 1] = f;
      lado[f * 4 + k] = e;
    }
  }
  const ne = aV.length / 2, novas = [];
  for (let f = 0; f < nf; f++) {
    const n = 4 - tri[f], c = nv + ne + f;
    for (let k = 0; k < n; k++) novas.push(faces[f * 4 + k], nv + lado[f * 4 + k], c, nv + lado[f * 4 + (k + n - 1) % n]);
  }
  return { nv, ne, nf, faces, tri, aV: Uint32Array.from(aV), aF: Int32Array.from(aF), novas: Uint32Array.from(novas), total: nv + ne + nf };
}

/** Aplica o plano a dados com `d` componentes por vértice. `linear`: só interpola, sem suavizar. */
export function subdividir(pl, dado, d, linear = false) {
  const { nv, ne, nf, faces, tri, aV, aF, total } = pl, r = new Float32Array(total * d);
  const F = (nv + ne) * d, E = nv * d;
  for (let f = 0; f < nf; f++) { const n = 4 - tri[f]; for (let k = 0; k < n; k++) for (let j = 0; j < d; j++) r[F + f * d + j] += dado[faces[f * 4 + k] * d + j] / n; }
  for (let e = 0; e < ne; e++) for (let j = 0; j < d; j++) {
    const m = (dado[aV[e * 2] * d + j] + dado[aV[e * 2 + 1] * d + j]) / 2, g = aF[e * 2 + 1];
    r[E + e * d + j] = linear || g < 0 ? m : m / 2 + (r[F + aF[e * 2] * d + j] + r[F + g * d + j]) / 4;
  }
  if (linear) { r.set(dado.subarray(0, nv * d)); return r; }
  const val = new Uint16Array(nv), borda = new Uint8Array(nv), sF = new Float32Array(nv * d), sE = new Float32Array(nv * d), sB = new Float32Array(nv * d), nF = new Uint16Array(nv);
  for (let f = 0; f < nf; f++) { const n = 4 - tri[f]; for (let k = 0; k < n; k++) { const v = faces[f * 4 + k]; nF[v]++; for (let j = 0; j < d; j++) sF[v * d + j] += r[F + f * d + j]; } }
  for (let e = 0; e < ne; e++) for (let s = 0; s < 2; s++) {
    const v = aV[e * 2 + s], o = aV[e * 2 + 1 - s]; val[v]++;
    const b = aF[e * 2 + 1] < 0; if (b) borda[v]++;
    for (let j = 0; j < d; j++) { const m = (dado[v * d + j] + dado[o * d + j]) / 2; sE[v * d + j] += m; if (b) sB[v * d + j] += m; }
  }
  for (let v = 0; v < nv; v++) {
    const n = val[v];
    for (let j = 0; j < d; j++) {
      const p = dado[v * d + j];
      r[v * d + j] = !n ? p : borda[v] >= 2 ? p / 2 + sB[v * d + j] / borda[v] / 2 : borda[v] ? p : (sF[v * d + j] / nF[v] + 2 * sE[v * d + j] / n + (n - 3) * p) / n;
    }
  }
  return r;
}

/** Quadriláteros → triângulos. */
export function triangular(faces) {
  const r = [];
  for (let i = 0; i < faces.length; i += 4) {
    const [a, b, c, e] = [faces[i], faces[i + 1], faces[i + 2], faces[i + 3]];
    r.push(a, b, c); if (e !== c) r.push(a, c, e);
  }
  return Uint32Array.from(r);
}

/** Normais suaves por vértice (ponderadas pela área). */
export function normais(pos, tris) {
  const n = new Float32Array(pos.length);
  for (let i = 0; i < tris.length; i += 3) {
    const a = tris[i] * 3, b = tris[i + 1] * 3, c = tris[i + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const q of [a, b, c]) { n[q] += x; n[q + 1] += y; n[q + 2] += z; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}

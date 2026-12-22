// Modelagem por campos de distância (SDF) + malha por "surface nets".
// O corpo inteiro nasce daqui: músculos são elipsoides fundidos suavemente.

const V = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};

/** Elipsoide alinhado aos eixos. */
export function elipsoide(c, r, extra = {}) {
  const R = Math.max(...r);
  return {
    ...extra,
    min: c.map((v) => v - R), max: c.map((v) => v + R), u: (x) => x - c[0],
    d(x, y, z) { return distElipsoide(x - c[0], y - c[1], z - c[2], r); },
  };
}

function distElipsoide(px, py, pz, r) {
  const ax = px / r[0], ay = py / r[1], az = pz / r[2];
  const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
  if (k0 < 1e-6) return -Math.min(r[0], r[1], r[2]);
  const bx = ax / r[0], by = ay / r[1], bz = az / r[2];
  const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
  return (k0 * (k0 - 1)) / k1;
}

/**
 * Ventre muscular: elipsoide esticado da origem `a` até a inserção `b`.
 * `larg` = meia-largura, `esp` = meia-espessura, `fora` = direção que aponta para a pele.
 */
export function ventre(a, b, larg, esp, fora = [0, 0, 1], extra = {}) {
  const ey = V.norm(V.sub(b, a));
  const f = V.sub(fora, ey.map((v) => v * V.dot(fora, ey)));
  const ez = V.norm(f);
  const ex = V.cross(ey, ez);
  const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const comp = Math.hypot(...V.sub(b, a)) / 2;
  const r = [larg, comp * 1.04, esp];
  const ext = [0, 1, 2].map((i) => Math.hypot(ex[i] * r[0], ey[i] * r[1], ez[i] * r[2]));
  return {
    ...extra,
    min: c.map((v, i) => v - ext[i]), max: c.map((v, i) => v + ext[i]),
    u: (x, y, z) => (x - c[0]) * ex[0] + (y - c[1]) * ex[1] + (z - c[2]) * ex[2], // posição transversal às fibras
    d(x, y, z) {
      const px = x - c[0], py = y - c[1], pz = z - c[2];
      return distElipsoide(
        px * ex[0] + py * ex[1] + pz * ex[2],
        px * ey[0] + py * ey[1] + pz * ey[2],
        px * ez[0] + py * ez[1] + pz * ez[2], r);
    },
  };
}

/** Cone arredondado (cápsula com raios diferentes nas pontas). */
export function cone(a, b, r1, r2 = r1, extra = {}) {
  const ba = V.sub(b, a), l2 = V.dot(ba, ba), rr = r1 - r2;
  const a2 = l2 - rr * rr, il2 = 1 / l2;
  const R = Math.max(r1, r2);
  return {
    ...extra,
    min: a.map((v, i) => Math.min(v, b[i]) - R), max: a.map((v, i) => Math.max(v, b[i]) + R),
    d(x, y, z) {
      const px = x - a[0], py = y - a[1], pz = z - a[2];
      const yy = px * ba[0] + py * ba[1] + pz * ba[2];
      const zz = yy - l2;
      const qx = px * l2 - ba[0] * yy, qy = py * l2 - ba[1] * yy, qz = pz * l2 - ba[2] * yy;
      const x2 = qx * qx + qy * qy + qz * qz;
      const y2 = yy * yy * l2, z2 = zz * zz * l2;
      const k = Math.sign(rr) * rr * rr * x2;
      if (Math.sign(zz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
      if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
      return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
    },
  };
}

function uniaoSuave(a, b, k) {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** Distância combinada em um ponto. `subtrai: true` numa primitiva faz recorte. */
export function avaliar(prims, x, y, z, espelho) {
  if (espelho && x < 0) x = -x;
  let d = 1;
  for (const p of prims) {
    const m = 0.05;
    if (x < p.min[0] - m || y < p.min[1] - m || z < p.min[2] - m || x > p.max[0] + m || y > p.max[1] + m || z > p.max[2] + m) continue;
    const dp = p.d(x, y, z);
    d = p.subtrai ? -uniaoSuave(-d, dp, p.k ?? 0.01) : uniaoSuave(d, dp, p.k ?? 0.01);
  }
  return d;
}

/**
 * Gera malha da superfície zero.
 * `espelho`: as primitivas descrevem só o lado x>=0 e o outro lado é copiado.
 */
export function gerarMalha(prims, { passo = 0.006, espelho = false } = {}) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of prims) if (!p.subtrai) for (let i = 0; i < 3; i++) {
    lo[i] = Math.min(lo[i], p.min[i]); hi[i] = Math.max(hi[i], p.max[i]);
  }
  const mg = passo * 4;
  if (espelho) { hi[0] = Math.ceil((hi[0] + mg) / passo) * passo; lo[0] = -hi[0]; }
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i] + (espelho && i === 0 ? 0 : 2 * mg)) / passo) + 1);
  const org = [espelho ? lo[0] : lo[0] - mg, lo[1] - mg, lo[2] - mg];
  const [nx, ny, nz] = n;
  const campo = new Float32Array(nx * ny * nz).fill(1);
  const meio = espelho ? (nx - 1) >> 1 : 0;
  const idx = (i, j, k) => i + nx * (j + ny * k);

  for (const p of prims) {
    const kk = p.k ?? 0.01, m = kk + 3 * passo;
    const i0 = Math.max(meio, Math.floor((p.min[0] - m - org[0]) / passo)), i1 = Math.min(nx - 1, Math.ceil((p.max[0] + m - org[0]) / passo));
    const j0 = Math.max(0, Math.floor((p.min[1] - m - org[1]) / passo)), j1 = Math.min(ny - 1, Math.ceil((p.max[1] + m - org[1]) / passo));
    const k0 = Math.max(0, Math.floor((p.min[2] - m - org[2]) / passo)), k1 = Math.min(nz - 1, Math.ceil((p.max[2] + m - org[2]) / passo));
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) {
      let q = idx(i0, j, k);
      const y = org[1] + j * passo, z = org[2] + k * passo;
      for (let i = i0; i <= i1; i++, q++) {
        const dp = p.d(org[0] + i * passo, y, z);
        campo[q] = p.subtrai ? -uniaoSuave(-campo[q], dp, kk) : uniaoSuave(campo[q], dp, kk);
      }
    }
  }
  if (espelho) {
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < meio; i++) campo[idx(i, j, k)] = campo[idx(nx - 1 - i, j, k)];
  }

  // Surface nets: um vértice por célula que cruza a superfície.
  const pos = [], tri = [];
  const vid = new Int32Array(nx * ny * nz).fill(-1);
  const c = new Float32Array(8);
  const arestas = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let dentro = 0;
    for (let v = 0; v < 8; v++) { c[v] = campo[idx(i + (v & 1), j + ((v >> 1) & 1), k + (v >> 2))]; if (c[v] < 0) dentro++; }
    if (dentro === 0 || dentro === 8) continue;
    let sx = 0, sy = 0, sz = 0, cnt = 0;
    for (const [a, b] of arestas) {
      if ((c[a] < 0) === (c[b] < 0)) continue;
      const t = c[a] / (c[a] - c[b]);
      sx += (a & 1) + t * ((b & 1) - (a & 1));
      sy += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1));
      sz += (a >> 2) + t * ((b >> 2) - (a >> 2));
      cnt++;
    }
    vid[idx(i, j, k)] = pos.length / 3;
    pos.push(org[0] + (i + sx / cnt) * passo, org[1] + (j + sy / cnt) * passo, org[2] + (k + sz / cnt) * passo);
  }
  const quad = (a, b, c2, d, inv) => { if (inv) tri.push(a, c2, b, a, d, c2); else tri.push(a, b, c2, a, c2, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = campo[idx(i, j, k)] < 0;
    if (s !== campo[idx(i + 1, j, k)] < 0) quad(vid[idx(i, j - 1, k - 1)], vid[idx(i, j, k - 1)], vid[idx(i, j, k)], vid[idx(i, j - 1, k)], !s);
    if (s !== campo[idx(i, j + 1, k)] < 0) quad(vid[idx(i - 1, j, k - 1)], vid[idx(i - 1, j, k)], vid[idx(i, j, k)], vid[idx(i, j, k - 1)], !s);
    if (s !== campo[idx(i, j, k + 1)] < 0) quad(vid[idx(i - 1, j - 1, k)], vid[idx(i, j - 1, k)], vid[idx(i, j, k)], vid[idx(i - 1, j, k)], !s);
  }

  // Projeta os vértices na superfície exata e calcula normais pelo gradiente.
  const P = new Float32Array(pos), N = new Float32Array(pos.length), ao = new Float32Array(pos.length / 3);
  const e = passo * 0.35;
  for (let q = 0; q < P.length; q += 3) {
    let x = P[q], y = P[q + 1], z = P[q + 2], gx, gy, gz;
    for (let it = 0; it < 3; it++) {
      gx = avaliar(prims, x + e, y, z, espelho) - avaliar(prims, x - e, y, z, espelho);
      gy = avaliar(prims, x, y + e, z, espelho) - avaliar(prims, x, y - e, z, espelho);
      gz = avaliar(prims, x, y, z + e, espelho) - avaliar(prims, x, y, z - e, espelho);
      const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
      if (it === 2) break;
      const d = Math.max(-passo, Math.min(passo, avaliar(prims, x, y, z, espelho)));
      x -= gx * d * 0.8; y -= gy * d * 0.8; z -= gz * d * 0.8;
    }
    P[q] = x; P[q + 1] = y; P[q + 2] = z; N[q] = gx; N[q + 1] = gy; N[q + 2] = gz;
    // Oclusão simples: quanto o espaço à frente do ponto está "tampado".
    const h1 = 0.012, h2 = 0.035;
    const o1 = avaliar(prims, x + gx * h1, y + gy * h1, z + gz * h1, espelho) / h1;
    const o2 = avaliar(prims, x + gx * h2, y + gy * h2, z + gz * h2, espelho) / h2;
    ao[q / 3] = Math.max(0, Math.min(1, 0.5 * Math.min(o1, 1) + 0.5 * Math.min(o2, 1)));
  }
  return { posicoes: P, normais: N, oclusao: ao, indices: new Uint32Array(tri) };
}

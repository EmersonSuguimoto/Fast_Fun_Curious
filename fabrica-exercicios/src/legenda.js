// Textos sobre o vídeo, desenhados em canvas 2D. Unidade base: largura/altura de 1080 px.
import { NOMES_MUSCULOS } from './musculos.js';

export const FORMATOS = {
  vertical: { nome: 'Vertical 9:16', w: 1080, h: 1920, area: { x: [-0.86, 0.86], y: [-0.40, null] } },
  quadrado: { nome: 'Quadrado 1:1', w: 1080, h: 1080, area: { x: [-0.88, 0.88], y: [-0.50, null] } },
  horizontal: { nome: 'Horizontal 16:9', w: 1920, h: 1080, area: { x: [-0.22, 0.94], y: [-0.86, 0.86] } },
};

const F = (peso, px) => `${peso} ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`;
const VERM = '#ff4630', LAR = '#ffa04a';
const entra = (t, ini, dur) => { const x = Math.max(0, Math.min(1, (t - ini) / dur)); return 1 - (1 - x) ** 3; };

export async function carregarFontes() {
  const base = '/node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-';
  await Promise.all([500, 600, 800].map(async (p) => {
    const f = new FontFace('Barlow Condensed', `url(${base}${p}-normal.woff2) format("woff2")`, { weight: String(p) });
    document.fonts.add(await f.load());
  }));
}

function quebrar(g, texto, larg) {
  const linhas = []; let l = '';
  for (const p of texto.split(' ')) { const n = l ? `${l} ${p}` : p; if (g.measureText(n).width > larg && l) { linhas.push(l); l = p; } else l = n; }
  linhas.push(l); return linhas;
}

const LAYOUT = {
  vertical: { x: 72, y: 132, larg: 936, tam: 150, umaLinha: 100, max: 2, sub: 50, ym: 1364, tm: 45, lm: 660, xr: 1008, yr: 1494, tr: 176, yb: 1548, yd: 1622, ld: 936, td: 52 },
  quadrado: { x: 56, y: 44, larg: 968, tam: 100, umaLinha: 70, max: 1, sub: 40, ym: 830, tm: 37, lm: 690, xr: 1024, yr: 938, tr: 138, yb: 974, yd: 1032, ld: 968, td: 41 },
  horizontal: { x: 96, y: 110, larg: 600, tam: 146, umaLinha: 120, max: 2, sub: 50, tm: 43, lm: 580, tr: 176, yb: 912, yd: 978, ld: 600, td: 48 },
};

/** Título: prefere uma linha grande; se não couber, quebra em até `max` linhas. */
function medirTitulo(g, texto, L) {
  const larg = (t) => g.measureText(t).width;
  g.font = F(800, L.tam);
  const um = Math.min(L.tam, Math.floor(L.tam * L.larg / larg(texto)));
  if (um >= L.umaLinha || L.max === 1) return { tam: um, linhas: [texto] };
  for (let tam = L.tam; ; tam -= 4) {
    g.font = F(800, tam);
    const linhas = quebrar(g, texto, L.larg);
    if (tam <= 40 || (linhas.length <= L.max && linhas.every((l) => larg(l) <= L.larg))) return { tam, linhas };
  }
}
const baseTitulo = (L, m) => L.y + m.tam * 0.76 + (m.linhas.length - 1) * m.tam * 0.92;

/** Região livre (em coordenadas −1..1) onde o manequim deve caber, descontando os textos. */
export function areaLivre(g, formato, ex) {
  const f = FORMATOS[formato], a = f.area;
  if (!ex) return { x: [-0.90, 0.90], y: [-0.88, 0.88] };
  if (a.y[1] !== null) return a;
  const L = LAYOUT[formato];
  g.save(); const fim = baseTitulo(L, medirTitulo(g, ex.nome, L)) + L.sub * 1.35 + 34; g.restore();
  return { x: a.x, y: [a.y[0], 1 - 2 * fim / f.h] };
}

function musculos(g, ex, x, y, larg, tam) {
  const nomes = (l) => l.map((m, i) => (i ? NOMES_MUSCULOS[m].toLowerCase() : NOMES_MUSCULOS[m])).join(', ');
  for (const [cor, ids, peso] of [[VERM, ex.primarios, 600], [LAR, ex.secundarios, 500]]) {
    if (!ids.length) continue;
    g.fillStyle = cor; g.beginPath(); g.roundRect(x, y - tam * 0.66, tam * 0.66, tam * 0.66, tam * 0.14); g.fill();
    g.fillStyle = '#fff'; g.font = F(peso, tam);
    for (const l of quebrar(g, nomes(ids), larg - tam)) { g.fillText(l, x + tam, y); y += tam * 1.14; }
    y += tam * 0.16;
  }
  return y;
}

/**
 * q: { t, rep, reps, fase, c, dica, dicaT }
 */
export function desenharLegenda(g, formato, ex, grupo, q) {
  const { w, h } = FORMATOS[formato];
  g.save();
  g.scale(g.canvas.width / w, g.canvas.height / h);
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  const L = LAYOUT[formato], horiz = formato === 'horizontal';

  // faixas de sombra para garantir leitura
  const sombra = (x0, y0, x1, y1, a) => { const s = g.createLinearGradient(x0, y0, x1, y1); s.addColorStop(0, `rgba(8,10,14,${a})`); s.addColorStop(1, 'rgba(8,10,14,0)'); g.fillStyle = s; g.fillRect(0, 0, w, h); };
  if (horiz) sombra(0, 0, w * 0.46, 0, 0.42); else { sombra(0, 0, 0, h * 0.26, 0.40); sombra(0, h, 0, h * 0.60, 0.52); }

  g.shadowColor = 'rgba(8,10,14,.75)'; g.shadowBlur = 16 * g.canvas.width / w; // leitura sobre peças claras

  // título
  const a = entra(q.t, 0.05, 0.5); g.globalAlpha = a; g.fillStyle = '#fff';
  const dx = (1 - a) * -40;
  const m = medirTitulo(g, ex.nome, L); g.font = F(800, m.tam);
  m.linhas.forEach((l, i) => g.fillText(l, L.x + dx, L.y + m.tam * 0.76 + i * m.tam * 0.92));
  const y = baseTitulo(L, m) + L.sub * 1.35;
  g.font = F(600, L.sub); g.fillStyle = grupo.destaque; g.fillText(grupo.nome, L.x + dx, y);
  const lg = g.measureText(grupo.nome).width;
  g.font = F(500, L.sub); g.fillStyle = 'rgba(255,255,255,.78)'; g.fillText(ex.equipamento, L.x + dx + lg + L.sub * 0.5, y);

  // músculos
  const b = entra(q.t, 0.25, 0.5); g.globalAlpha = b;
  const ym = L.ym ?? y + 96;
  musculos(g, ex, L.x, ym + L.tm * 0.7, L.lm, L.tm);

  // contador de repetições + fase
  const xr = horiz ? L.x : L.xr, yr = horiz ? L.yb - 40 : L.yr;
  g.textAlign = horiz ? 'left' : 'right';
  g.fillStyle = '#fff'; g.font = F(800, L.tr);
  g.fillText(String(q.rep), xr, yr);
  const ln = g.measureText(String(q.rep)).width;
  g.font = F(600, L.tm); g.fillStyle = 'rgba(255,255,255,.78)';
  if (horiz) {
    g.fillText(`de ${q.reps}`, xr + ln + 20, yr); g.fillStyle = grupo.destaque; g.fillText(q.fase, xr + ln + 20, yr - L.tm * 1.25);
  } else {
    g.fillText(`de ${q.reps}`, xr - ln - 18, yr); g.fillStyle = grupo.destaque; g.fillText(q.fase, xr - ln - 18, yr - L.tm * 1.25);
  }
  g.textAlign = 'left';

  // barra de amplitude do movimento
  const yb = L.yb, lb = horiz ? L.ld : w - 2 * L.x;
  g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.roundRect(L.x, yb, lb, 8, 4); g.fill();
  g.fillStyle = grupo.destaque; g.beginPath(); g.roundRect(L.x, yb, Math.max(8, lb * q.c), 8, 4); g.fill();

  // dica
  g.globalAlpha = b * entra(q.dicaT, 0, 0.35);
  g.font = F(600, L.td); g.fillStyle = '#fff';
  quebrar(g, q.dica, L.ld).forEach((l, i) => g.fillText(l, L.x, L.yd + i * L.td * 1.12));
  g.restore();
}

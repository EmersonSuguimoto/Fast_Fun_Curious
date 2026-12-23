import { Motor, Tela } from './motor.js'; import { CENAS } from './cenas.js';
const q = new URLSearchParams(location.search), L = +(q.get('largura') || 1920), M = new Motor(L, Math.round(L * 9 / 16), { msaa: q.get('msaa') !== '0', malha: +(q.get('malha') || 760), aniso: +(q.get('aniso') || 2) }), T = new Tela(M), $ = i => document.getElementById(i);
await M.carregar(); $('palco').append(M.tela); const feitas = new Map();
async function abrir(id) { const c = CENAS.find(c => c.id === id); if (!feitas.has(id)) { await c.prep(M); feitas.set(id, c); } return c; }
window.lista = () => CENAS.map(c => ({ id: c.id, nome: c.nome, dur: c.dur }));
window.textos = v => { M.textos = v; };
window.quadro = async (id, t) => { const c = await abrir(id); await c.quadro(M, T, t); };
window.jpeg = async (id, t, ql = .96) => { await window.quadro(id, t); return M.tela.toDataURL('image/jpeg', ql).slice(23); };
window.pronto = true;
if (!q.has('render')) { CENAS.forEach(c => $('cena').add(new Option(`${c.id} · ${c.nome}`, c.id))); $('cena').value = q.get('cena') || 'C01'; let toca = false, t = +(q.get('t') || 0), ant = 0, ocup = false;
  const pinta = async () => { if (ocup) return; ocup = true; const c = await abrir($('cena').value); $('t').value = t / c.dur; $('est').textContent = `${t.toFixed(1)} s / ${c.dur} s`; await c.quadro(M, T, t); ocup = false; };
  const ciclo = async a => { if (!toca) return; const c = CENAS.find(c => c.id === $('cena').value); t += (a - ant) / 1000; ant = a; if (t >= c.dur) t = 0; await pinta(); requestAnimationFrame(ciclo); };
  $('play').onclick = () => { toca = !toca; $('play').textContent = toca ? 'Pausar' : 'Tocar'; ant = performance.now(); if (toca) requestAnimationFrame(ciclo); }; $('t').oninput = () => { t = $('t').value * CENAS.find(c => c.id === $('cena').value).dur; pinta(); }; $('cena').onchange = () => { t = 0; pinta(); }; $('txt').onchange = () => { M.textos = $('txt').checked; pinta(); }; pinta(); }

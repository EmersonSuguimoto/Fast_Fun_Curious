// Preview interativo: mesma cena e mesma linha do tempo usadas pelo render.
import { Estudio } from './estudio.js';
import { GRUPOS, EXERCICIOS } from './exercicios/index.js';

const $ = (id) => document.getElementById(id);
let atual = location.hash.slice(1), t = 0, tocando = true, ultimo = performance.now();
if (!EXERCICIOS.some((e) => e.id === atual)) atual = EXERCICIOS[0].id;

for (const g of Object.values(GRUPOS)) {
  const h = document.createElement('h2'); h.textContent = g.nome; h.style.setProperty('--cor', g.destaque); $('lista').append(h);
  for (const e of g.exercicios) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = e.nome; b.dataset.id = e.id; b.style.setProperty('--cor', g.destaque);
    b.onclick = () => trocar(e.id); $('lista').append(b);
  }
}

await new Promise((r) => setTimeout(r, 30)); // deixa a mensagem de carregamento aparecer
const est = await Estudio.criar({ formato: 'vertical', escala: 0.6 });
$('carregando').replaceWith(est.canvas);

function comando() {
  const f = $('formato').value, r = $('reps').value, m = $('manequim').value, mu = $('musculos').value;
  $('cmd').textContent = `node render.mjs --exercicio ${atual}${m === 'homem' ? '' : ` --manequim ${m}`}${mu === 'auto' ? '' : ` --musculos ${mu}`}${f === 'vertical' ? '' : ` --formato ${f}`}${r === '6' ? '' : ` --reps ${r}`}${$('legenda').checked ? '' : ' --sem-legenda'}`;
}
function trocar(id) {
  atual = id; t = 0; history.replaceState(null, '', `#${id}`); est.carregar(id);
  document.documentElement.style.setProperty('--grupo', est.grupo.destaque);
  document.querySelectorAll('nav button').forEach((b) => b.setAttribute('aria-current', b.dataset.id === id));
  comando();
}
function tocar(v) { tocando = v; $('tocar').textContent = v ? 'Pausar' : 'Tocar'; $('tocar').setAttribute('aria-pressed', v); }

$('tocar').onclick = () => tocar(!tocando);
$('tempo').oninput = (e) => { tocar(false); t = e.target.value * est.duracao * 0.9999; };
$('manequim').onchange = async (e) => { await est.trocarManequim(e.target.value); comando(); };
$('musculos').onchange = (e) => { est.musculos = e.target.value; comando(); };
$('formato').onchange = (e) => { est.formatar(e.target.value); comando(); };
$('reps').onchange = (e) => { est.reps = Math.max(1, Math.min(50, Math.round(+e.target.value) || 6)); e.target.value = est.reps; t = 0; comando(); };
$('legenda').onchange = (e) => { est.legenda = e.target.checked; est.formatar(est.formato); comando(); };
$('copiar').onclick = async () => { await navigator.clipboard.writeText($('cmd').textContent); $('copiar').textContent = 'Copiado'; setTimeout(() => { $('copiar').textContent = 'Copiar comando'; }, 1500); };

trocar(atual);
requestAnimationFrame(function laco(agora) {
  if (tocando) t = (t + Math.min(0.1, (agora - ultimo) / 1000)) % est.duracao;
  ultimo = agora;
  est.quadro(t);
  if (tocando) $('tempo').value = t / est.duracao;
  $('relogio').textContent = `${t.toFixed(1).replace('.', ',')} / ${est.duracao.toFixed(1).replace('.', ',')} s`;
  requestAnimationFrame(laco);
});

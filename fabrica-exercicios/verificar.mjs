// Confere todos os exercícios sem renderizar: alcance das mãos/pés, ângulos articulares, contato com o piso e continuidade.
import { EXERCICIOS } from './src/exercicios/index.js';
import { NOMES_MUSCULOS } from './src/corpo.js';
import { resolverPose } from './src/esqueleto.js';

const PASSOS = 40;
let ruins = 0;
const ids = new Set();
for (const ex of EXERCICIOS) {
  const probs = new Map();
  const anota = (msg, c) => { const k = msg.replace(/[\d.,]+/g, '#'); if (!probs.has(k)) probs.set(k, `${msg} (c=${c.toFixed(2)})`); };
  try {
    if (ids.has(ex.id)) throw new Error('id repetido'); ids.add(ex.id);
    for (const m of [...ex.primarios, ...ex.secundarios]) if (!NOMES_MUSCULOS[m]) throw new Error(`músculo desconhecido: ${m}`);
    const pecas = ex.montar();
    let ant = {};
    for (let i = 0; i <= PASSOS; i++) {
      const c = i / PASSOS, r = resolverPose(ex.pose(c));
      ex.animar?.(c, pecas, r);
      r.avisos.forEach((a) => anota(a, c));
      const atual = {};
      for (const l of ['E', 'D']) {
        const pts = { mão: r.pegadas[l].pos, joelho: r.ossos['joe' + l].p, cotovelo: r.ossos['cot' + l].p, tornozelo: r.ossos['pe' + l].p };
        for (const [n, p] of Object.entries(pts)) {
          if (![p.x, p.y, p.z].every(Number.isFinite)) throw new Error(`${n} ${l} com posição inválida em c=${c}`);
          if (p.y < (n === 'mão' ? -0.02 : 0.03)) anota(`${n} ${l} atravessa o piso`, c);
          if (ant[l]?.[n].distanceTo(p) > 0.10) anota(`${n} ${l} dá um salto`, c);
        }
        atual[l] = pts;
      }
      ant = atual;
    }
  } catch (e) { probs.set('erro', e.stack.split('\n').slice(0, 2).join(' ')); }
  console.log(`${probs.size ? '✗' : '✓'} ${ex.grupo.padEnd(12)} ${ex.id}`);
  for (const m of probs.values()) console.log(`    - ${m}`);
  if (probs.size) ruins++;
}
console.log(`\n${EXERCICIOS.length - ruins}/${EXERCICIOS.length} exercícios sem problemas`);
process.exitCode = ruins ? 1 : 0;

#!/usr/bin/env node
// Linha de produção: transforma exercícios em MP4 usando Chromium headless + ffmpeg.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { iniciarServidor } from './servidor.mjs';
import { MODELOS } from './src/corpo.js';
import { EXERCICIOS, GRUPOS, buscar } from './src/exercicios/index.js';

const AJUDA = `
Fábrica de vídeos de exercícios

  node render.mjs --exercicio supino-reto        um exercício (repita a opção para vários)
  node render.mjs --grupo peito                  todos os exercícios de um grupo muscular
  node render.mjs --tudo                         catálogo inteiro

Opções
  --manequim homem|mulher|ambos                  padrão: homem
  --musculos auto|corpo|pele                     auto: abre a pele sobre os músculos trabalhados e mostra
                                                 a musculatura toda na tomada de foco; corpo: sempre toda;
                                                 pele: nunca mostra por dentro
  --formato vertical|quadrado|horizontal         padrão: vertical (1080x1920)
  --reps N          repetições por vídeo         padrão: 6
  --fps N           quadros por segundo          padrão: 30
  --escala N        0.5 = metade da resolução    padrão: 1
  --paralelo N      navegadores em paralelo     padrão: automático (1 com placa de vídeo)
  --rascunho        atalho para --escala 0.5 --fps 15
  --sem-legenda     só a animação, sem textos
  --compilar        junta os vídeos: um arquivo por grupo (e um geral) para cada manequim
  --folha           gera imagens de conferência em vez de vídeo
  --saida PASTA     padrão: ./saida
  --listar          mostra grupos e exercícios
`;

const { values: op } = parseArgs({
  options: {
    exercicio: { type: 'string', multiple: true, short: 'e' }, grupo: { type: 'string', multiple: true, short: 'g' }, tudo: { type: 'boolean' },
    manequim: { type: 'string', default: 'homem', short: 'm' }, musculos: { type: 'string', default: 'auto' }, formato: { type: 'string', default: 'vertical' }, reps: { type: 'string', default: '6' }, fps: { type: 'string' }, escala: { type: 'string' },
    paralelo: { type: 'string' }, rascunho: { type: 'boolean' }, 'sem-legenda': { type: 'boolean' }, compilar: { type: 'boolean' }, folha: { type: 'boolean' },
    saida: { type: 'string' }, listar: { type: 'boolean' }, ajuda: { type: 'boolean', short: 'h' },
  },
});
const sair = (m) => { console.error(m); process.exit(1); };

if (op.listar) {
  for (const [id, g] of Object.entries(GRUPOS)) { console.log(`\n${g.nome}  (--grupo ${id})`); g.exercicios.forEach((e) => console.log(`  ${e.id.padEnd(26)} ${e.nome}`)); }
  process.exit(0);
}
if (op.ajuda || !(op.exercicio || op.grupo || op.tudo)) { console.log(AJUDA); process.exit(op.ajuda ? 0 : 1); }
if (!['vertical', 'quadrado', 'horizontal'].includes(op.formato)) sair(`Formato inválido: ${op.formato}`);
const manequins = op.manequim === 'ambos' ? Object.keys(MODELOS) : [op.manequim];
if (!MODELOS[manequins[0]]) sair(`Manequim inválido: ${op.manequim}. Opções: ${Object.keys(MODELOS).join(', ')}, ambos`);
if (!['auto', 'corpo', 'pele'].includes(op.musculos)) sair(`Opção inválida em --musculos: ${op.musculos}. Use auto, corpo ou pele`);
for (const g of op.grupo ?? []) if (!GRUPOS[g]) sair(`Grupo inválido: ${g}. Opções: ${Object.keys(GRUPOS).join(', ')}`);

let lista = op.tudo ? EXERCICIOS : [];
try { lista = [...new Set([...lista, ...(op.grupo ?? []).flatMap((g) => GRUPOS[g].exercicios), ...(op.exercicio ?? []).map(buscar)])]; } catch (e) { sair(e.message); }
const numero = (nome, v, min, max) => { const n = Number(v); if (!(n >= min && n <= max)) sair(`--${nome} deve ficar entre ${min} e ${max}`); return n; };
const fps = numero('fps', op.fps ?? (op.rascunho ? 15 : 30), 1, 60), escala = numero('escala', op.escala ?? (op.rascunho ? 0.5 : 1), 0.1, 2), reps = Math.round(numero('reps', op.reps, 1, 50));
let paralelo = op.folha ? 1 : op.paralelo ? Math.round(numero('paralelo', op.paralelo, 1, 16)) : 0; // 0 = decidir pela placa de vídeo
if (!op.folha && spawnSync('ffmpeg', ['-version']).error) sair('ffmpeg não encontrado. Instale com: brew install ffmpeg | winget install ffmpeg | apt install ffmpeg');

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const saida = path.resolve(op.saida ?? path.join(RAIZ, 'saida')); mkdirSync(saida, { recursive: true });

async function abrirNavegador() {
  const { chromium } = await import('playwright');
  const args = ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'];
  // canal 'chromium' = Chrome completo sem janela, que consegue usar a placa de vídeo; {} é a versão reduzida, sem GPU
  const tentativas = [{ channel: 'chromium' }, { channel: 'chrome' }, { channel: 'msedge' }, {}];
  if (process.env.CHROME_PATH) tentativas.unshift({ executablePath: process.env.CHROME_PATH });
  for (const t of tentativas) { try { return await chromium.launch({ ...t, args }); } catch { /* tenta o próximo */ } }
  sair('Nenhum navegador encontrado. Rode: npx playwright install chromium');
}

const naTodas = (fn, arg) => Promise.all(pags.map((p) => p.evaluate(fn, arg)));
const { srv, url } = await iniciarServidor(0);
const navs = [], pags = [];
const opcoes = { formato: op.formato, escala: op.folha ? 0.3 * (op.escala ? escala : 1) : escala, reps, legenda: !op['sem-legenda'], manequim: manequins[0], musculos: op.musculos };
async function abrirPagina() {
  const nav = await abrirNavegador(), p = await nav.newPage();
  p.on('pageerror', (e) => console.error('[página]', e.message));
  await p.goto(`${url}/render.html`);
  await p.waitForFunction('window.pronto', null, { timeout: 60000 });
  navs.push(nav); pags.push(p);
  return p.evaluate((o) => fabrica.iniciar(o), opcoes);
}
const gpu = await abrirPagina(), pag = pags[0];
const semPlaca = /swiftshader|llvmpipe|software/i.test(gpu);
if (!paralelo) paralelo = semPlaca ? Math.min(4, availableParallelism()) : 1;
await Promise.all(Array.from({ length: paralelo - 1 }, abrirPagina));
console.log(`Render: ${semPlaca ? 'processador (sem placa de vídeo)' : gpu}, ${paralelo} em paralelo`);

const feitos = [], fila = manequins.flatMap((m) => lista.map((ex) => ({ m, ex })));
let vestido = manequins[0];
for (const [i, { m, ex }] of fila.entries()) {
  if (m !== vestido) { await naTodas((x) => fabrica.manequim(x), m); vestido = m; }
  const rot = `[${i + 1}/${fila.length}] ${ex.nome} (${m})`;
  if (op.folha) {
    const arq = path.join(saida, `folha-${ex.id}-${m}.jpg`);
    writeFileSync(arq, Buffer.from(await pag.evaluate((id) => fabrica.folha(id), ex.id), 'base64')); console.log(`${rot} → ${arq}`); continue;
  }
  const [{ duracao }] = await naTodas((id) => fabrica.carregar(id), ex.id);
  const total = Math.round(duracao * fps), pasta = path.join(saida, ex.grupo); mkdirSync(pasta, { recursive: true });
  const arq = path.join(pasta, `${ex.id}-${m}-${op.formato}.mp4`);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', arq], { stdio: ['pipe', 'inherit', 'inherit'] });
  const fim = new Promise((ok, erro) => { ff.on('close', (c) => (c === 0 ? ok() : erro(new Error(`ffmpeg saiu com código ${c}`)))); ff.stdin.on('error', erro); });
  const t0 = Date.now();
  for (let q = 0; q < total; q += paralelo) {
    const lote = await Promise.all(pags.slice(0, total - q).map((p, k) => p.evaluate((t) => fabrica.quadro(t), (q + k) / fps)));
    for (const b of lote) if (!ff.stdin.write(Buffer.from(b, 'base64'))) await Promise.race([new Promise((r) => ff.stdin.once('drain', r)), fim]);
    if (process.stdout.isTTY || q % (60 * paralelo) === 0) process.stdout.write(`${process.stdout.isTTY ? '\r' : ''}${rot}  ${q + 1}/${total} quadros  ${((Date.now() - t0) / (q + 1)).toFixed(0)} ms/quadro${process.stdout.isTTY ? '   ' : '\n'}`);
  }
  ff.stdin.end(); await fim;
  console.log(`${process.stdout.isTTY ? '\r' : ''}${rot} → ${arq}  (${duracao.toFixed(1)} s de vídeo em ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  feitos.push({ m, ex, arq });
}
await Promise.all(navs.map((n) => n.close())); srv.close();

if (op.compilar && feitos.length) {
  const juntar = (nome, itens) => {
    const txt = path.join(saida, `.lista-${nome}.txt`), arq = path.join(saida, `treino-${nome}-${op.formato}.mp4`);
    writeFileSync(txt, itens.map((f) => `file '${f.arq.replaceAll("'", "'\\''")}'`).join('\n'));
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', txt, '-c', 'copy', '-movflags', '+faststart', arq], { stdio: 'inherit' });
    rmSync(txt); if (r.status !== 0) sair(`Falha ao compilar ${nome}`);
    console.log(`Treino → ${arq}`);
  };
  for (const m of manequins) {
    const meus = feitos.filter((f) => f.m === m), grupos = [...new Set(meus.map((f) => f.ex.grupo))];
    for (const g of grupos) juntar(`${g}-${m}`, meus.filter((f) => f.ex.grupo === g));
    if (grupos.length > 1) juntar(`completo-${m}`, meus);
  }
}

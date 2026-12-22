// Proporções dos manequins, articulações na pose de repouso e medidas da mão e do tênis.
// Medidas em metros, manequim de 1,80 m olhando para +Z, braços abertos a 65° da vertical.
import { elipsoide, cone } from './sdf.js';

const ANG_BRACO = 65 * Math.PI / 180;
/** Comprimento dos ossos do braço, igual nos dois modelos: os mesmos exercícios servem para ambos. */
export const L_BRACO = 0.295, L_ANTE = 0.262;
/** Raio da pegada nas barras e halteres. */
export const RAIO_BARRA = 0.0145;
/** Onde o centro da barra passa na mão fechada: Y = punho→dedos, Z = palma, X = oposto ao polegar. */
export const PEGADA = [0, 0.088, 0.031];

/**
 * Modelos de manequim.
 *  ombro      distância do centro até a articulação do ombro
 *  definicao  relevo dos músculos na pele, em metros
 *  barra      profundidade (z) da barra apoiada no trapézio
 *  topo       altura da cabeça com o cabelo
 *  formas     mistura das formas do MakeHuman (só vale ao rodar ferramentas/gerar-corpos.mjs)
 */
export const MODELOS = {
  homem: {
    nome: 'Homem', ombro: 0.188, definicao: 0.0070, tenis: 1, topo: 1.82, barra: -0.104,
    formas: { musculo: 1.12, ideal: 0.9, extras: {
      'torso/torso-muscle-pectoral-incr': 0.75, 'torso/torso-muscle-dorsi-incr': 0.6, 'torso/torso-vshape-incr': 0.35, 'stomach/stomach-tone-incr': 0.9,
      'LADO/upperarm-muscle-incr': 0.75, 'LADO/upperarm-shoulder-muscle-incr': 0.7, 'LADO/lowerarm-muscle-incr': 0.55, 'LADO/upperleg-muscle-incr': 0.6, 'LADO/lowerleg-muscle-incr': 0.6,
    } },
  },
  mulher: {
    nome: 'Mulher', ombro: 0.170, definicao: 0.0022, tenis: 0.92, topo: 1.84, barra: -0.103,
    formas: { musculo: 0.80, ideal: 0.8, extras: {
      'torso/torso-muscle-dorsi-incr': 0.15, 'stomach/stomach-tone-incr': 0.5, 'LADO/upperarm-muscle-incr': 0.2, 'LADO/upperarm-shoulder-muscle-incr': 0.2, 'LADO/upperleg-muscle-incr': 0.35, 'LADO/lowerleg-muscle-incr': 0.2,
      'breast/female-young-maxmuscle-averageweight-averagecup-maxfirmness': 0.5,
    } },
  },
};

/** Articulações na pose de repouso (lado esquerdo). */
export function articulacoes(ombroX) {
  const d = [Math.sin(ANG_BRACO), -Math.cos(ANG_BRACO), 0];
  const ombro = [ombroX, 1.452, -0.012];
  const mais = (p, s) => p.map((v, i) => v + d[i] * s);
  const cotovelo = mais(ombro, L_BRACO), punho = mais(cotovelo, L_ANTE);
  return {
    dirBraco: d,
    pelve: [0, 0.96, -0.005], lombar: [0, 1.06, -0.03], torax: [0, 1.22, -0.03],
    pescoco: [0, 1.50, -0.03], cabeca: [0, 1.595, -0.005],
    clav: [0.025, 1.45, 0.0], ombro, cotovelo, punho,
    quadril: [0.104, 0.925, -0.005], joelho: [0.110, 0.500, 0.005], tornozelo: [0.112, 0.088, -0.012],
    bola: [0.120, 0.0, 0.118],
  };
}

const prontos = {};
export function criarCorpo(modelo = 'homem') {
  const M = MODELOS[modelo];
  if (!M) throw new Error(`Manequim "${modelo}" não existe. Opções: ${Object.keys(MODELOS).join(', ')}`);
  return prontos[modelo] ??= { modelo, M, J: articulacoes(M.ombro) };
}

// ---------------------------------------------------------------- tênis — coordenadas de repouso do lado esquerdo
export function primsTenis() {
  const x = 0.112;
  return [
    cone([x, 0.100, -0.020], [x, 0.070, -0.020], 0.0430, 0.0430, { k: 0 }),            // cano
    cone([x, 0.050, -0.045], [x + 0.002, 0.048, 0.030], 0.0400, 0.0400, { k: 0.02 }),  // calcanhar / meio
    cone([x + 0.002, 0.078, 0.000], [x + 0.006, 0.046, 0.110], 0.0360, 0.0300, { k: 0.03 }),
    elipsoide([x + 0.007, 0.034, 0.125], [0.0460, 0.0300, 0.0620], { k: 0.025 }),      // bico
    // recorte da sola: metade de baixo achatada
    { k: 0.004, subtrai: true, min: [-1, -1, -1], max: [1, 1, 1], d: (_x, y) => y - 0.004 },
    // boca do tênis
    { k: 0.004, subtrai: true, min: [-1, -1, -1], max: [1, 2, 1], d: (_x, y, z) => 0.108 - y - 0.12 * (z + 0.02) },
  ];
}

// Pequenas funções usadas nas definições de exercício.
import { resolverPose } from './esqueleto.js';
import { J, PEGADA } from './corpo.js';

export const G = Math.PI / 180;
/** Interpola números e vetores: mix(a, b, c) com c de 0 a 1. */
export const mix = (a, b, c) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * c) : a + (b - a) * c);
export const sen = (g) => Math.sin(g * G);
export const cos = (g) => Math.cos(g * G);
/** Ponto num arco no plano lateral (YZ): 0° = para baixo, 90° = para a frente. */
export const arco = (centro, raio, graus) => [centro[0], centro[1] - raio * cos(graus), centro[2] + raio * sen(graus)];
/** Distância do cotovelo até a barra na mão. */
export const RAIO_PEGADA = J.L_ANTE + PEGADA[1];

/** Altura em que a barra fica pendurada com os braços estendidos, dado o tronco da pose. */
export function pendurado(pose, x, z, folga = 0.004) {
  const o = resolverPose({ ...pose, maos: undefined, bracos: undefined }).ossos.omE.p;
  const L = J.L_BRACO + J.L_ANTE + PEGADA[1] - folga - 0.006;
  return o.y - Math.sqrt(Math.max(0.01, L * L - (x - o.x) ** 2 - (z - o.z) ** 2));
}

/** Posição da pelve para que um ponto do tronco (em repouso) caia em `mundo` com inclinação `rx`. */
export function pelvePor(pontoRepouso, mundo, rx) {
  const dy = pontoRepouso[1] - J.pelve[1], dz = pontoRepouso[2] - J.pelve[2];
  return [0, mundo[1] - (dy * cos(rx) - dz * sen(rx)), mundo[2] - (dy * sen(rx) + dz * cos(rx))];
}

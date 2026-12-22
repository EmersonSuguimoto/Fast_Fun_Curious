// Catálogo: grupos musculares (com identidade de cor) e seus exercícios.
import peito from './peito.js';
import costas from './costas.js';
import ombros from './ombros.js';
import { biceps, triceps } from './bracos.js';
import { quadriceps, gluteos, panturrilha } from './pernas.js';
import abdomen from './abdomen.js';

export const GRUPOS = {
  peito: { nome: 'Peito', fundo: '#3a5a70', destaque: '#bfe3f2', exercicios: peito },
  costas: { nome: 'Costas', fundo: '#3c5f4e', destaque: '#c4ecd0', exercicios: costas },
  ombros: { nome: 'Ombros', fundo: '#2f6168', destaque: '#b5eeea', exercicios: ombros },
  biceps: { nome: 'Bíceps', fundo: '#4c4f7a', destaque: '#d0d2ff', exercicios: biceps },
  triceps: { nome: 'Tríceps', fundo: '#5d4a74', destaque: '#e3cfff', exercicios: triceps },
  quadriceps: { nome: 'Quadríceps', fundo: '#3f4f80', destaque: '#c6d6ff', exercicios: quadriceps },
  gluteos: { nome: 'Glúteos e posterior', fundo: '#6a4462', destaque: '#ffd0ea', exercicios: gluteos },
  panturrilha: { nome: 'Panturrilha', fundo: '#4f5c3f', destaque: '#dcedbd', exercicios: panturrilha },
  abdomen: { nome: 'Abdômen', fundo: '#4a5564', destaque: '#d5dfec', exercicios: abdomen },
};

export const EXERCICIOS = Object.entries(GRUPOS).flatMap(([grupo, g]) => g.exercicios.map((e) => Object.assign(e, { grupo })));

export function buscar(id) {
  const e = EXERCICIOS.find((x) => x.id === id);
  if (!e) throw new Error(`Exercício "${id}" não existe. Opções: ${EXERCICIOS.map((x) => x.id).join(', ')}`);
  return e;
}

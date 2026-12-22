import * as eq from '../equipamentos.js';
import { mix, sen, cos } from '../util.js';

export default [
  {
    id: 'abdominal-supra', nome: 'Abdominal supra', equipamento: 'Colchonete',
    primarios: ['abdomen'], secundarios: ['obliquos'],
    tempo: { ida: 1.0, pausaFim: 0.35, volta: 1.3, pausaInicio: 0.2 }, fases: ['Sobe', 'Desce'], forca: 'ida',
    dicas: ['Tire só as escápulas do chão', 'Não puxe o pescoço com as mãos', 'Solte o ar ao subir'],
    vistas: [[58, 16], [90, 6]], foco: [48, 34],
    montar: () => ({ tapete: eq.colchonete({ z: -0.12 }) }),
    pose: (c) => ({
      quadril: { pos: [0, 0.135, 0.10], rot: [mix(-90, -88, c), 0, 0] }, coluna: { lombar: mix(0, 16, c), torax: mix(0, 30, c) }, cabeca: { flex: mix(2, 16, c) },
      pes: { E: { bola: [0.15, 0.024, 0.66], yaw: 6, polo: [0.05, 1, 0.3] } },
      maos: { E: { ref: 'cabeca', aberta: true, alvo: [0.086, 1.700, -0.070], dir: [-0.45, 0.45, -0.75], polegar: [0, -0.85, -0.5], polo: [1, 0.05, -0.12] } },
    }),
  },
  {
    id: 'elevacao-de-pernas', nome: 'Elevação de pernas', equipamento: 'Colchonete',
    primarios: ['abdomen'], secundarios: ['obliquos', 'quadriceps'],
    tempo: { ida: 1.2, pausaFim: 0.2, volta: 1.7, pausaInicio: 0.2 }, fases: ['Sobe', 'Desce'], forca: 'ida',
    dicas: ['Lombar sempre colada no chão', 'Desça sem encostar os pés', 'Movimento lento, sem impulso'],
    vistas: [[62, 14], [90, 6]], foco: [52, 32],
    montar: () => ({ tapete: eq.colchonete({ z: -0.12 }) }),
    pose: (c) => {
      const a = mix(8, 86, c);
      return {
        quadril: { pos: [0, 0.135, 0.02], rot: [mix(-90, -84, c), 0, 0] }, coluna: { lombar: mix(0, -4, c) }, cabeca: { flex: 6 },
        pernas: { E: { dir: [0.012, sen(a), cos(a)], frente: [0, cos(a), -sen(a)], joelho: mix(5, 9, c), tornozelo: 22 } },
        maos: { E: { aberta: true, alvo: [0.27, 0.026, 0.06], dir: [0, 0, 1], polegar: [-1, 0, 0], polo: [1, 0.35, 0] } },
      };
    },
  },
];

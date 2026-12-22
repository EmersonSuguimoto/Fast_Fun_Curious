import * as eq from '../equipamentos.js';
import { mix, arco, RAIO_PEGADA } from '../util.js';

const EM_PE = { quadril: { pos: [0, 0.955, -0.01], rot: [2, 0, 0] }, cabeca: { flex: 2 }, pes: { E: { bola: [0.14, 0, 0.115], yaw: 10 } } };

export const biceps = [
  {
    id: 'rosca-direta', nome: 'Rosca direta', equipamento: 'Barra',
    primarios: ['biceps'], secundarios: ['braquial', 'antebraco'],
    tempo: { ida: 1.1, pausaFim: 0.3, volta: 1.5, pausaInicio: 0.2 }, fases: ['Sobe', 'Desce'], forca: 'ida',
    dicas: ['Cotovelos colados ao lado do corpo', 'Só o antebraço se move', 'Desça até quase estender o braço'],
    vistas: [[36, 8], [6, 8]], foco: [16, 10],
    montar: () => ({ barra: eq.barra({ comp: 1.35, curta: true, anilhas: [0.125, 0.10] }) }),
    pose: (c) => ({
      ...EM_PE, ombros: { protr: 2 },
      maos: { E: { alvo: [0.215, ...arco([0, mix(1.165, 1.180, c), mix(0.0, 0.035, c)], RAIO_PEGADA, mix(17, 138, c)).slice(1)], polegar: [1, 0, 0], polo: [0.12, -0.7, -1], punho: mix(0, 8, c) } },
    }),
    animar: (c, p, r) => eq.prenderNasDuas(p.barra, r.pegadas),
  },
  {
    id: 'rosca-martelo', nome: 'Rosca martelo', equipamento: 'Halteres',
    primarios: ['biceps', 'braquial'], secundarios: ['antebraco', 'deltoide_ant'],
    tempo: { ida: 1.0, pausaFim: 0.3, volta: 1.4, pausaInicio: 0.2 }, fases: ['Sobe', 'Desce'], forca: 'ida',
    dicas: ['Palmas viradas uma para a outra', 'Punhos firmes do início ao fim', 'Evite jogar o tronco para trás'],
    vistas: [[42, 8], [90, 5]], foco: [66, 8],
    montar: () => ({ hE: eq.halter(), hD: eq.halter() }),
    pose: (c) => ({ ...EM_PE, bracos: { E: { dir: [0.13, -1, mix(0.0, 0.13, c)], flex: [0.02, 0, 1], cotovelo: mix(9, 128, c), giro: 90 } } }),
    animar: (c, p, r) => { eq.prender(p.hE, r.pegadas.E); eq.prender(p.hD, r.pegadas.D); },
  },
];

export const triceps = [
  {
    id: 'triceps-na-polia', nome: 'Tríceps na polia', equipamento: 'Polia alta',
    primarios: ['triceps'], secundarios: ['antebraco'],
    tempo: { ida: 1.0, pausaFim: 0.35, volta: 1.4, pausaInicio: 0.2 }, fases: ['Empurra', 'Volta devagar'], forca: 'ida',
    dicas: ['Cotovelos fixos ao lado do tronco', 'Estenda o braço até o fim', 'Volte só até 90 graus'],
    vistas: [[128, 8], [90, 5]], foco: [118, 8],
    enquadrar: () => [[0, 2.22, 0.98], [0, 2.22, 0.36]],
    montar: () => ({ torre: eq.torreCabo({ z: 0.98, saida: [0, 2.10, 0.36] }), barra: eq.barraPuxada({ meia: 0.24 }) }),
    pose: (c) => ({
      quadril: { pos: [0, 0.945, -0.055], rot: [10, 0, 0] }, coluna: { torax: 3 }, cabeca: { flex: -4 }, pes: { E: { bola: [0.14, 0, 0.115], yaw: 10 } },
      ombros: { protr: 2, elev: -3 },
      maos: { E: { alvo: [0.165, ...arco([0, 1.150, 0.045], RAIO_PEGADA, mix(106, 17, c)).slice(1)], polegar: [-1, 0, 0], polo: [0.25, -0.5, -1], punho: 0 } },
    }),
    animar: (c, p, r) => { eq.prenderNasDuas(p.barra, r.pegadas); p.torre.atualizar(p.barra.position.clone().setY(p.barra.position.y + 0.05), 0.82); },
  },
  {
    id: 'triceps-testa', nome: 'Tríceps testa', equipamento: 'Barra e banco',
    primarios: ['triceps'], secundarios: ['antebraco'],
    tempo: { ida: 1.5, pausaFim: 0.2, volta: 1.0, pausaInicio: 0.3 }, fases: ['Desce', 'Estende'], forca: 'volta',
    dicas: ['Braços parados, só o antebraço dobra', 'Cotovelos apontados para cima', 'Leve a barra até a linha da testa'],
    vistas: [[62, 14], [90, 6]], foco: [36, 14],
    montar: () => ({ banco: eq.banco(), barra: eq.barra({ comp: 1.35, curta: true, anilhas: [0.125] }) }),
    pose: (c) => {
      const t = mix(6, 116, c) * Math.PI / 180;
      return {
        quadril: { pos: [0, 0.560, 0.25], rot: [-90, 0, 0] }, coluna: { lombar: -4, torax: -3 }, cabeca: { flex: 4 },
        pes: { E: { bola: [0.27, 0, 0.77], yaw: 14, polo: [0.25, 1, 0.5] } },
        maos: { E: { alvo: [0.165, 0.838 + RAIO_PEGADA * Math.cos(t), -0.300 - RAIO_PEGADA * Math.sin(t)], polegar: [-1, 0, 0], polo: [0.18, 0.55, 1] } },
      };
    },
    animar: (c, p, r) => eq.prenderNasDuas(p.barra, r.pegadas),
  },
];

import * as eq from '../equipamentos.js';
import { mix, sen, cos } from '../util.js';

export default [
  {
    id: 'desenvolvimento-halteres', nome: 'Desenvolvimento com halteres', equipamento: 'Halteres e banco',
    primarios: ['deltoide_ant', 'deltoide_lat'], secundarios: ['triceps', 'trapezio'],
    tempo: { ida: 1.1, pausaFim: 0.2, volta: 1.5, pausaInicio: 0.2 }, fases: ['Empurra', 'Desce'], forca: 'ida',
    dicas: ['Costas apoiadas e abdômen firme', 'Suba sem bater um halter no outro', 'Desça até a altura das orelhas'],
    vistas: [[30, 8], [80, 8]], foco: [62, 12],
    montar: () => ({ banco: eq.bancoEncosto({ topo: 0.46, ang: 80, z: 0.0 }), hE: eq.halter(), hD: eq.halter() }),
    pose: (c) => ({
      quadril: { pos: [0, 0.562, 0.0], rot: [-10, 0, 0] }, coluna: { lombar: 0, torax: 2 }, cabeca: { flex: 6 },
      pes: { E: { bola: [0.22, 0, 0.56], yaw: 16, polo: [0.25, 1, 0.6] } },
      maos: { E: { alvo: [mix(0.385, 0.190, c), mix(1.235, 1.640, c), mix(0.0, -0.03, c)], polegar: [-1, 0, mix(0.12, 0, c)], polo: mix([0.7, -1, 0.25], [1, -0.4, 0.35], c) } },
    }),
    animar: (c, p, r) => { eq.prender(p.hE, r.pegadas.E); eq.prender(p.hD, r.pegadas.D); },
  },
  {
    id: 'elevacao-lateral', nome: 'Elevação lateral', equipamento: 'Halteres',
    primarios: ['deltoide_lat'], secundarios: ['trapezio', 'deltoide_ant'],
    tempo: { ida: 1.1, pausaFim: 0.3, volta: 1.5, pausaInicio: 0.2 }, fases: ['Sobe', 'Desce'], forca: 'ida',
    dicas: ['Suba só até a linha dos ombros', 'Cotovelos levemente flexionados', 'Conduza com o cotovelo, não com a mão'],
    vistas: [[18, 6], [152, 10]], foco: [58, 14],
    montar: () => ({ hE: eq.halter(), hD: eq.halter() }),
    pose: (c) => {
      const a = mix(11, 86, c);
      return {
        quadril: { pos: [0, 0.953, -0.01], rot: [5, 0, 0] }, coluna: { torax: 2 }, cabeca: { flex: -4 }, pes: { E: { bola: [0.15, 0, 0.115], yaw: 10 } },
        bracos: { E: { dir: [sen(a), -cos(a), 0.16 * sen(a) + 0.04], flex: [0, 0.05, 1], cotovelo: 17, giro: mix(82, 94, c) } },
      };
    },
    animar: (c, p, r) => { eq.prender(p.hE, r.pegadas.E); eq.prender(p.hD, r.pegadas.D); },
  },
  {
    id: 'elevacao-frontal', nome: 'Elevação frontal', equipamento: 'Halteres',
    primarios: ['deltoide_ant'], secundarios: ['deltoide_lat', 'peitoral'],
    tempo: { ida: 1.1, pausaFim: 0.3, volta: 1.5, pausaInicio: 0.2 }, fases: ['Sobe', 'Desce'], forca: 'ida',
    dicas: ['Suba até a altura dos olhos', 'Tronco parado, sem impulso', 'Desça devagar até a coxa'],
    vistas: [[52, 8], [90, 5]], foco: [42, 12],
    montar: () => ({ hE: eq.halter(), hD: eq.halter() }),
    pose: (c) => {
      const a = mix(10, 94, c);
      return {
        quadril: { pos: [0, 0.953, -0.015], rot: [mix(3, 0, c), 0, 0] }, coluna: { torax: 1 }, cabeca: { flex: -2 }, pes: { E: { bola: [0.14, 0, 0.115], yaw: 10 } },
        bracos: { E: { dir: [mix(0.13, 0.07, c), -cos(a), sen(a)], flex: [0.0, sen(a), cos(a)], cotovelo: 13, polegar: [-1, 0, 0] } },
      };
    },
    animar: (c, p, r) => { eq.prender(p.hE, r.pegadas.E); eq.prender(p.hD, r.pegadas.D); },
  },
];

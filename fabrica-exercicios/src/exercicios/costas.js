import * as eq from '../equipamentos.js';
import { mix, pendurado } from '../util.js';

export default [
  {
    id: 'puxada-frontal', nome: 'Puxada frontal', equipamento: 'Polia alta',
    primarios: ['dorsal'], secundarios: ['biceps', 'costas_meio', 'deltoide_post'],
    tempo: { ida: 1.1, pausaFim: 0.3, volta: 1.6, pausaInicio: 0.2 }, fases: ['Puxa', 'Solta devagar'], forca: 'ida',
    dicas: ['Puxe a barra até a parte alta do peito', 'Leve os cotovelos para baixo e para trás', 'Peito aberto, sem balançar o tronco'],
    vistas: [[214, 12], [128, 8]], foco: [196, 10],
    enquadrar: () => [[0, 2.27, 0.9], [0, 2.27, 0.2]],
    montar: () => ({ torre: eq.torreCabo({ z: 0.88, saida: [0, 2.14, 0.17] }), assento: eq.assentoPuxada({ topo: 0.48 }), barra: eq.barraPuxada() }),
    pose: (c) => ({
      quadril: { pos: [0, 0.585, 0.02], rot: [mix(-7, -15, c), 0, 0] }, coluna: { lombar: -3, torax: mix(-2, -7, c) }, cabeca: { flex: mix(-6, 6, c) },
      ombros: { elev: mix(6, -9, c), protr: mix(0, -8, c) },
      pes: { E: { bola: [0.17, 0, 0.56], yaw: 10, polo: [0.1, 1, 0.6] } },
      maos: { E: { alvo: [0.415, mix(1.625, 1.175, c), mix(0.10, 0.165, c)], polegar: [-1, 0, 0], polo: mix([1, -0.5, 0.1], [0.55, -1, -0.45], c) } },
    }),
    animar: (c, p, r) => { eq.prenderNasDuas(p.barra, r.pegadas); p.torre.atualizar(p.barra.position.clone().setY(p.barra.position.y + 0.05), 0.46); },
  },
  {
    id: 'remada-curvada', nome: 'Remada curvada', equipamento: 'Barra',
    primarios: ['dorsal', 'costas_meio'], secundarios: ['romboides', 'trapezio', 'biceps', 'lombar'],
    tempo: { ida: 1.0, pausaFim: 0.3, volta: 1.4, pausaInicio: 0.2 }, fases: ['Puxa', 'Desce'], forca: 'ida',
    dicas: ['Tronco inclinado e coluna neutra', 'Puxe a barra em direção ao umbigo', 'Junte as escápulas no fim do movimento'],
    vistas: [[128, 14], [48, 8]], foco: [168, 38],
    montar: () => ({ barra: eq.barra({ anilhas: [0.225] }) }),
    pose: (c, esq) => {
      const p = {
        quadril: { pos: [0, 0.865, -0.185], rot: [54, 0, 0] }, coluna: { lombar: 2, torax: mix(4, 0, c) }, cabeca: { flex: -26 },
        ombros: { protr: mix(10, -14, c), elev: mix(2, -2, c) }, pes: { E: { bola: [0.15, 0, 0.09], yaw: 10 } },
      };
      const z0 = 0.215, y0 = pendurado(esq, p, 0.30, z0);
      p.maos = { E: { alvo: [0.30, mix(y0, 0.862, c), mix(z0, 0.075, c)], polegar: [-1, 0, 0], polo: mix([0.5, 0.4, -1], [0.45, 1, -0.75], c) } };
      return p;
    },
    animar: (c, p, r) => eq.prenderNasDuas(p.barra, r.pegadas),
  },
  {
    id: 'barra-fixa', nome: 'Barra fixa', equipamento: 'Barra fixa',
    primarios: ['dorsal'], secundarios: ['biceps', 'costas_meio', 'trapezio', 'antebraco'],
    tempo: { ida: 1.2, pausaFim: 0.25, volta: 1.6, pausaInicio: 0.25 }, fases: ['Sobe', 'Desce'], forca: 'ida',
    dicas: ['Comece com os braços estendidos', 'Suba até o queixo passar da barra', 'Desça controlando, sem despencar'],
    vistas: [[205, 4], [145, 6]], foco: [190, 4],
    enquadrar: () => [[0.68, 0, -0.42], [-0.68, 0, -0.42]],
    montar: () => ({ portico: eq.portico({ alt: 2.32 }) }),
    pose: (c) => ({
      quadril: { pos: [0, mix(1.240, 1.700, c), mix(-0.03, -0.165, c)], rot: [mix(2, -7, c), 0, 0] }, coluna: { lombar: -2, torax: mix(-1, -8, c) }, cabeca: { flex: mix(-4, -4, c) },
      ombros: { elev: mix(8, -8, c), protr: mix(0, -8, c) },
      pernas: { E: { dir: [0.03, -1, mix(0.04, 0.14, c)], frente: [0, 0, 1], joelho: mix(58, 74, c), tornozelo: 28 } },
      maos: { E: { alvo: [0.38, 2.32, 0], polegar: [-1, 0, 0], polo: mix([1, -0.4, 0.1], [0.6, -1, -0.15], c) } },
    }),
  },
];

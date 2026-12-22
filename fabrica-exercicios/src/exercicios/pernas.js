import * as eq from '../equipamentos.js';
import { mix, sen, cos, pendurado, pelvePor } from '../util.js';

// Onde a barra apoia no trapézio (coordenada de repouso): encostada na pele de cada modelo.
const nasCostas = ({ corpo }) => [0, 1.492, corpo.M.barra];

export const quadriceps = [
  {
    id: 'agachamento-livre', nome: 'Agachamento livre', equipamento: 'Barra e suporte',
    primarios: ['quadriceps', 'gluteo'], secundarios: ['adutores', 'posterior', 'lombar'],
    tempo: { ida: 1.6, pausaFim: 0.2, volta: 1.1, pausaInicio: 0.3 }, fases: ['Desce', 'Sobe'], forca: 'volta',
    dicas: ['Joelhos na direção da ponta dos pés', 'Peito aberto e coluna neutra', 'Desça até a coxa passar da paralela'],
    vistas: [[40, 8], [90, 4]], foco: [48, 2],
    montar: () => ({ barra: eq.barra(), suporte: eq.montantes({ x: 0.54, z: -0.62, alt: 1.62, gancho: 1.38 }) }),
    pose: (c, esq) => {
      const rx = mix(5, 35, c), y = mix(0.945, 0.505, c), barra = nasCostas(esq);
      const z = pelvePor(barra, [0, 0, 0.045], rx + 3)[2];
      return {
        quadril: { pos: [0, y, z], rot: [rx, 0, 0] }, coluna: { lombar: 1, torax: 2 }, cabeca: { flex: mix(-2, -20, c) },
        pes: { E: { bola: [0.205, 0, 0.115], yaw: 20, polo: [0.42, 0, 1] } }, ombros: { protr: -8, elev: 2 },
        maos: { E: { ref: 'torax', alvo: [0.40, barra[1], barra[2]], polegar: [-1, 0, 0], polo: [0.2, -1, -0.55] } },
      };
    },
    animar: (c, p, r, esq) => { p.barra.position.copy(r.ponto('torax', nasCostas(esq))); },
  },
  {
    id: 'leg-press-45', nome: 'Leg press 45°', equipamento: 'Leg press',
    primarios: ['quadriceps', 'gluteo'], secundarios: ['posterior', 'adutores'],
    tempo: { ida: 1.6, pausaFim: 0.2, volta: 1.1, pausaInicio: 0.3 }, fases: ['Desce', 'Empurra'], forca: 'volta',
    dicas: ['Lombar sempre apoiada no encosto', 'Empurre com o pé inteiro', 'Não trave os joelhos no topo'],
    vistas: [[66, 12], [90, 6]], foco: [98, 16],
    enquadrar: () => [[0.33, 0, 1.12], [0.33, 0, -0.74], [0.4, 1.4, 1.05]],
    montar: () => ({ maquina: eq.legPress({ quadril: [0, 0.46, 0], angEnc: 38 }) }),
    pose: (c) => {
      const P = [0, Math.SQRT1_2, Math.SQRT1_2], F = [0, Math.SQRT1_2, -Math.SQRT1_2];
      const s = mix(0.935, 0.610, c), f = 0.215;
      return {
        quadril: { pos: [0, 0.495, 0.0], rot: [-50, 0, 0] }, coluna: { lombar: 2, torax: 4 }, cabeca: { flex: 12 },
        pes: { E: { bola: [0.165, 0.46 + P[1] * s + F[1] * f, P[2] * s + F[2] * f], frente: [0.14, F[1], F[2]], cima: [0, -P[1], -P[2]], polo: [0.32, 1, -0.55] } },
        maos: { E: { alvo: [0.275, 0.385, 0.0], polegar: [0, 0.6, 0.8], polo: [0.7, 0.2, -1] } },
      };
    },
    animar: (c, p) => p.maquina.deslizar(mix(0.935, 0.610, c)),
  },
  {
    id: 'cadeira-extensora', nome: 'Cadeira extensora', equipamento: 'Cadeira extensora',
    primarios: ['quadriceps'], secundarios: [],
    tempo: { ida: 1.0, pausaFim: 0.4, volta: 1.5, pausaInicio: 0.2 }, fases: ['Estende', 'Desce'], forca: 'ida',
    dicas: ['Joelho alinhado com o eixo da máquina', 'Segure um instante no topo', 'Desça devagar, sem soltar o peso'],
    vistas: [[50, 10], [90, 5]], foco: [38, 26],
    montar: () => ({ maquina: eq.cadeiraExtensora({ topo: 0.56, joelho: [0, 0.625, 0.435], perna: 0.335 }) }),
    pose: (c) => ({
      quadril: { pos: [0, 0.665, 0.0], rot: [-12, 0, 0] }, coluna: { lombar: 2, torax: 3 }, cabeca: { flex: 8 },
      pernas: { E: { dir: [0.05, 0.0, 1], frente: [0, 1, 0], joelho: mix(96, 6, c), tornozelo: mix(0, -14, c) } },
      maos: { E: { alvo: [0.255, 0.60, 0.03], polegar: [0, 0, 1], polo: [0.5, 0.3, -1], dir: [0, -1, 0.1] } },
    }),
    animar: (c, p) => { p.maquina.braco.rotation.x = -mix(-6, 84, c) * Math.PI / 180; },
  },
];

export const gluteos = [
  {
    id: 'stiff', nome: 'Stiff', equipamento: 'Barra',
    primarios: ['posterior', 'gluteo'], secundarios: ['lombar', 'trapezio'],
    tempo: { ida: 1.7, pausaFim: 0.2, volta: 1.1, pausaInicio: 0.3 }, fases: ['Desce', 'Sobe'], forca: 'volta',
    dicas: ['Empurre o quadril para trás', 'Barra sempre rente às pernas', 'Joelhos semiflexionados e coluna reta'],
    vistas: [[122, 8], [90, 5]], foco: [150, 4],
    montar: () => ({ barra: eq.barra({ anilhas: [0.17, 0.14] }) }),
    pose: (c, esq) => {
      const p = {
        quadril: { pos: [0, mix(0.955, 0.897, c), mix(-0.015, -0.222, c)], rot: [mix(3, 72, c), 0, 0] }, coluna: { lombar: mix(0, 3, c), torax: mix(0, 4, c) }, cabeca: { flex: mix(0, -22, c) },
        pes: { E: { bola: [0.125, 0, 0.115], yaw: 6 } }, ombros: { protr: 4 },
      };
      const x = 0.245, z = mix(0.125, 0.140, Math.sin(c * Math.PI / 2));
      p.maos = { E: { alvo: [x, pendurado(esq, p, x, z), z], polegar: [-1, 0, 0], polo: [1, 0, -0.6] } };
      return p;
    },
    animar: (c, p, r) => eq.prenderNasDuas(p.barra, r.pegadas),
  },
  {
    id: 'elevacao-pelvica', nome: 'Elevação pélvica', equipamento: 'Barra e banco',
    primarios: ['gluteo'], secundarios: ['posterior', 'adutores'],
    tempo: { ida: 1.0, pausaFim: 0.5, volta: 1.4, pausaInicio: 0.2 }, fases: ['Sobe', 'Desce'], forca: 'ida',
    dicas: ['Escápulas apoiadas na borda do banco', 'Queixo levemente recolhido', 'Aperte os glúteos no topo'],
    vistas: [[52, 12], [128, 12]], foco: [50, -2],
    montar: () => ({ banco: eq.bancoTransversal({ topo: 0.42, z: -0.56 }), barra: eq.barra({ anilhas: [0.17, 0.17] }), almofada: eq.almofadaBarra() }),
    pose: (c) => {
      const rx = mix(-56, -90, c);
      const pos = pelvePor([0, 1.335, -0.112], [0, 0.415, -0.43], rx);
      return {
        quadril: { pos, rot: [rx, 0, 0] }, coluna: { lombar: 0, torax: 0 }, cabeca: { flex: mix(14, 34, c) },
        pes: { E: { bola: [0.185, 0, 0.555], yaw: 12, polo: [0.22, 1, 0.5] } },
        maos: { E: { ref: 'pelve', alvo: [0.36, 0.955, 0.142], polegar: [-1, 0, 0], polo: [0.8, 0.0, -1] } },
      };
    },
    animar: (c, p, r) => { p.barra.position.copy(r.ponto('pelve', [0, 0.955, 0.142])); p.almofada.position.copy(p.barra.position); },
  },
  {
    id: 'afundo-halteres', nome: 'Afundo com halteres', equipamento: 'Halteres',
    primarios: ['gluteo', 'quadriceps'], secundarios: ['gluteo_medio', 'posterior', 'adutores'],
    tempo: { ida: 1.4, pausaFim: 0.2, volta: 1.0, pausaInicio: 0.2 }, fases: ['Desce', 'Sobe'], forca: 'volta',
    dicas: ['Desça na vertical, não para a frente', 'Joelho da frente sobre o pé', 'Joelho de trás quase toca o chão'],
    vistas: [[58, 8], [90, 5]], foco: [112, 6],
    montar: () => ({ hE: eq.halter(), hD: eq.halter() }),
    pose: (c) => ({
      quadril: { pos: [0, mix(0.880, 0.545, c), mix(0.01, 0.0, c)], rot: [mix(4, 9, c), 0, 0] }, coluna: { torax: 1 }, cabeca: { flex: -4 },
      pes: { E: { bola: [0.115, 0, 0.475], yaw: 4, polo: [0.05, 0.2, 1] }, D: { bola: [-0.115, 0, -0.405], yaw: -2, calc: mix(38, 62, c), polo: [-0.05, -0.5, 1] } },
      bracos: { E: { dir: [0.17, -1, 0.02], flex: [0, 0, 1], cotovelo: 8, giro: 88 } },
    }),
    animar: (c, p, r) => { eq.prender(p.hE, r.pegadas.E); eq.prender(p.hD, r.pegadas.D); },
  },
];

export const panturrilha = [
  {
    id: 'panturrilha-em-pe', nome: 'Panturrilha em pé', equipamento: 'Degrau e halteres',
    primarios: ['panturrilha', 'soleo'], secundarios: [],
    tempo: { ida: 0.9, pausaFim: 0.4, volta: 1.3, pausaInicio: 0.25 }, fases: ['Sobe', 'Desce'], forca: 'ida',
    dicas: ['Alongue bem com o calcanhar embaixo', 'Suba o máximo na ponta dos pés', 'Segure um segundo no topo'],
    vistas: [[140, 6], [90, 4]], foco: [158, 6],
    montar: () => ({ degrau: eq.degrau({ alt: 0.14, z: 0.235, prof: 0.30 }), hE: eq.halter(), hD: eq.halter() }),
    pose: (c) => {
      const a = mix(-17, 40, c), ty = 0.14 + 0.088 * cos(a) + 0.130 * sen(a), tz = 0.115 - 0.130 * cos(a) + 0.088 * sen(a);
      return {
        quadril: { pos: [0, ty + 0.869, tz + 0.004], rot: [1, 0, 0] }, cabeca: { flex: 2 },
        pes: { E: { bola: [0.125, 0.14, 0.115], yaw: 4, calc: a } },
        bracos: { E: { dir: [0.17, -1, 0.02], flex: [0, 0, 1], cotovelo: 8, giro: 88 } },
      };
    },
    animar: (c, p, r) => { eq.prender(p.hE, r.pegadas.E); eq.prender(p.hD, r.pegadas.D); },
  },
];

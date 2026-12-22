import * as eq from '../equipamentos.js';
import { mix, sen, cos } from '../util.js';

const DEITADO = { pos: [0, 0.560, 0.25], rot: [-90, 0, 0] };
const PES_BANCO = { E: { bola: [0.27, 0, 0.77], yaw: 14, polo: [0.25, 1, 0.5] } };

export default [
  {
    id: 'supino-reto', nome: 'Supino reto', equipamento: 'Barra e banco',
    primarios: ['peitoral'], secundarios: ['triceps', 'deltoide_ant'],
    tempo: { ida: 1.5, pausaFim: 0.2, volta: 1.0, pausaInicio: 0.3 }, fases: ['Desce', 'Empurra'], forca: 'volta',
    dicas: ['Escápulas juntas e coladas no banco', 'Cotovelos a cerca de 60° do tronco', 'Desça a barra até a linha do peito'],
    vistas: [[38, 16], [10, 32]], foco: [16, 46],
    enquadrar: () => [[-0.7, 1.36, -0.235]],
    montar: () => ({ banco: eq.banco(), suporte: eq.montantes({ x: 0.52, z: -0.52, gancho: 1.0 }), barra: eq.barra() }),
    pose: (c) => ({
      quadril: DEITADO, coluna: { lombar: -5, torax: -5 }, cabeca: { flex: 8 }, ombros: { protr: mix(4, -8, c) }, pes: PES_BANCO,
      maos: { E: { alvo: [0.40, mix(1.13, 0.715, c), mix(-0.235, -0.135, c)], polegar: [-1, 0, 0], polo: [0.85, -0.7, 0.42], punho: -6 } },
    }),
    animar: (c, p, r) => eq.prenderNasDuas(p.barra, r.pegadas),
  },
  {
    id: 'crucifixo-halteres', nome: 'Crucifixo com halteres', equipamento: 'Halteres e banco',
    primarios: ['peitoral'], secundarios: ['deltoide_ant', 'biceps'],
    tempo: { ida: 1.8, pausaFim: 0.2, volta: 1.3, pausaInicio: 0.2 }, fases: ['Abre', 'Fecha'], forca: 'volta',
    dicas: ['Mantenha os cotovelos levemente flexionados', 'Abra até sentir o peito alongar', 'Feche como se abraçasse uma árvore'],
    vistas: [[28, 20], [8, 26]], foco: [22, 44],
    montar: () => ({ banco: eq.banco(), hE: eq.halter(), hD: eq.halter() }),
    pose: (c) => {
      const a = mix(8, 84, c);
      return {
        quadril: DEITADO, coluna: { lombar: -4, torax: -4 }, cabeca: { flex: 8 }, ombros: { protr: mix(8, -6, c) }, pes: PES_BANCO,
        bracos: { E: { dir: [sen(a), cos(a), 0.10], flex: [-cos(a), sen(a), 0], cotovelo: mix(16, 34, c), giro: 4 } },
      };
    },
    animar: (c, p, r) => { eq.prender(p.hE, r.pegadas.E); eq.prender(p.hD, r.pegadas.D); },
  },
  {
    id: 'flexao-de-braco', nome: 'Flexão de braço', equipamento: 'Peso do corpo',
    primarios: ['peitoral'], secundarios: ['triceps', 'deltoide_ant', 'serratil'],
    tempo: { ida: 1.3, pausaFim: 0.15, volta: 0.9, pausaInicio: 0.2 }, fases: ['Desce', 'Empurra'], forca: 'volta',
    dicas: ['Corpo reto da cabeça aos calcanhares', 'Abdômen e glúteos contraídos', 'Cotovelos a 45°, não abertos em T'],
    vistas: [[62, 12], [90, 5]], foco: [40, 4],
    montar: () => ({}),
    pose: (c) => {
      const a = mix(19, 6.5, c), torn = [0, 0.139, -0.944];
      return {
        quadril: { pos: [0, torn[1] + 0.868 * sen(a) + 0.007, torn[2] + 0.868 * cos(a)], rot: [90 - a, 0, 0] },
        coluna: { lombar: 1, torax: 0 }, cabeca: { flex: -14 }, ombros: { protr: mix(8, -6, c) },
        pes: { E: { bola: [0.115, 0, -1.02], yaw: 0, calc: 86, polo: [0, -1, 0.1] } },
        maos: { E: { alvo: [0.285, 0.0, 0.40], aberta: true, dir: [-0.08, 0, 1], polegar: [-1, 0, 0], polo: [0.75, 0.25, -0.9] } },
      };
    },
  },
];

// Anatomia do manequim: primitivas SDF do lado esquerdo (+X), espelhadas para o direito.
// Medidas em metros, manequim de 1,80 m olhando para +Z, braços abertos a 65° da vertical.
import { elipsoide, ventre, cone } from './sdf.js';

export const ANG_BRACO = 65 * Math.PI / 180;

/** Articulações na pose de repouso (lado esquerdo). */
export const J = (() => {
  const d = [Math.sin(ANG_BRACO), -Math.cos(ANG_BRACO), 0];
  const ombro = [0.188, 1.452, -0.012];
  const L_BRACO = 0.295, L_ANTE = 0.262;
  const mais = (p, s) => p.map((v, i) => v + d[i] * s);
  const cotovelo = mais(ombro, L_BRACO), punho = mais(cotovelo, L_ANTE);
  return {
    dirBraco: d, L_BRACO, L_ANTE,
    pelve: [0, 0.96, -0.005], lombar: [0, 1.06, -0.03], torax: [0, 1.22, -0.03],
    pescoco: [0, 1.50, -0.03], cabeca: [0, 1.595, -0.005],
    clav: [0.025, 1.45, 0.0], ombro, cotovelo, punho,
    quadril: [0.095, 0.925, -0.005], joelho: [0.108, 0.500, 0.005], tornozelo: [0.112, 0.088, -0.012],
    bola: [0.120, 0.0, 0.118],
  };
})();

/** Ponto no sistema do braço: s ao longo do osso, u para a face lateral, f para a frente (bíceps). */
export function noBraco(s, u, f) {
  const d = J.dirBraco, up = [-d[1], d[0], 0];
  return [J.ombro[0] + d[0] * s + up[0] * u, J.ombro[1] + d[1] * s + up[1] * u, J.ombro[2] + f];
}

const m = (id) => ({ musculo: id });

// ---------------------------------------------------------------- base (ossos, tronco, cabeça)
const base = [
  // cabeça: crânio, face, queixo e um sugerido de nariz/sobrancelha — rosto neutro de manequim
  elipsoide([0, 1.706, -0.004], [0.074, 0.094, 0.093], { k: 0.0 }),
  elipsoide([0, 1.652, 0.030], [0.056, 0.076, 0.062], { k: 0.035 }),
  elipsoide([0, 1.597, 0.058], [0.026, 0.017, 0.024], { k: 0.03 }),
  cone([0.0, 1.690, 0.082], [0, 1.655, 0.092], 0.008, 0.012, { k: 0.026 }),
  cone([0.010, 1.702, 0.076], [0.045, 1.698, 0.058], 0.009, 0.008, { k: 0.026 }),
  cone([0.018, 1.600, 0.050], [0.058, 1.645, -0.005], 0.014, 0.012, { k: 0.025 }),
  elipsoide([0.076, 1.668, -0.010], [0.009, 0.028, 0.018], { k: 0.008 }),
  // pescoço e tronco
  cone([0, 1.46, -0.030], [0, 1.62, -0.012], 0.058, 0.052, { k: 0.02 }),
  cone([0.0, 1.545, -0.036], [0.120, 1.470, -0.028], 0.040, 0.036, { k: 0.04 }),
  elipsoide([0, 1.315, -0.012], [0.148, 0.190, 0.100], { k: 0.03 }),
  elipsoide([0, 1.110, -0.004], [0.116, 0.170, 0.088], { k: 0.04 }),
  elipsoide([0, 0.965, -0.008], [0.142, 0.100, 0.094], { k: 0.04 }),
  cone([0.02, 1.435, -0.02], [0.172, 1.448, -0.014], 0.048, 0.044, { k: 0.03 }),
  // braço
  cone(noBraco(0, 0, 0), noBraco(J.L_BRACO, 0, 0), 0.040, 0.031, { k: 0.025 }),
  elipsoide(noBraco(J.L_BRACO, 0, -0.004), [0.033, 0.033, 0.034], { k: 0.015 }),
  cone(noBraco(J.L_BRACO, 0, 0), noBraco(J.L_BRACO + J.L_ANTE, 0, 0), 0.031, 0.0235, { k: 0.015 }),
  // perna
  cone([0.094, 0.900, -0.002], [0.107, 0.510, 0.004], 0.080, 0.048, { k: 0.035 }),
  elipsoide([0.108, 0.500, 0.006], [0.047, 0.052, 0.048], { k: 0.02 }),
  elipsoide([0.108, 0.505, 0.047], [0.023, 0.028, 0.013], { k: 0.014 }),
  cone([0.108, 0.490, 0.002], [0.112, 0.085, -0.012], 0.043, 0.031, { k: 0.02 }),
  cone([0.111, 0.270, -0.038], [0.112, 0.060, -0.046], 0.012, 0.012, { k: 0.02 }),
];

// ---------------------------------------------------------------- músculos
const K = 0.009;
const musculos = [
  // peitoral: feixes convergindo para o úmero
  ventre([0.012, 1.432, 0.072], [0.232, 1.418, 0.018], 0.034, 0.024, [0, 0.3, 1], { k: 0.014, ...m('peitoral') }),
  ventre([0.006, 1.378, 0.082], [0.225, 1.402, 0.022], 0.044, 0.032, [0.1, 0, 1], { k: 0.012, ...m('peitoral') }),
  ventre([0.010, 1.330, 0.080], [0.215, 1.385, 0.018], 0.040, 0.030, [0.1, -0.1, 1], { k: 0.012, ...m('peitoral') }),
  // deltoide
  ventre([0.140, 1.474, 0.022], noBraco(0.155, 0.018, 0.020), 0.032, 0.026, [0, 0.5, 1], { k: 0.014, ...m('deltoide_ant') }),
  ventre([0.158, 1.490, -0.012], noBraco(0.165, 0.030, -0.006), 0.034, 0.026, [0.3, 1, 0], { k: 0.012, ...m('deltoide_lat') }),
  ventre([0.140, 1.472, -0.052], noBraco(0.155, 0.018, -0.028), 0.031, 0.025, [0, 0.5, -1], { k: 0.012, ...m('deltoide_post') }),
  // braço
  ventre(noBraco(0.075, 0.009, 0.022), noBraco(0.275, 0.006, 0.020), 0.020, 0.025, [0, 0, 1], { k: 0.010, ...m('biceps') }),
  ventre(noBraco(0.085, -0.012, 0.022), noBraco(0.270, -0.010, 0.020), 0.020, 0.024, [0, 0, 1], { k: 0.006, ...m('biceps') }),
  ventre(noBraco(0.170, 0.022, 0.004), noBraco(0.310, 0.016, 0.012), 0.015, 0.017, [0, 1, 0], { k: K, ...m('biceps') }),
  ventre(noBraco(0.045, 0.014, -0.022), noBraco(0.250, 0.014, -0.022), 0.022, 0.025, [0, 0.4, -1], { k: 0.010, ...m('triceps') }),
  ventre(noBraco(0.030, -0.018, -0.018), noBraco(0.250, -0.013, -0.024), 0.022, 0.026, [0, -0.4, -1], { k: 0.007, ...m('triceps') }),
  ventre(noBraco(0.160, 0.0, -0.022), noBraco(0.290, 0.0, -0.020), 0.018, 0.018, [0, 0, -1], { k: K, ...m('triceps') }),
  // antebraço
  ventre(noBraco(0.245, 0.018, 0.010), noBraco(0.445, 0.010, 0.010), 0.018, 0.021, [0, 1, 0.5], { k: K, ...m('antebraco') }),
  ventre(noBraco(0.290, -0.014, 0.010), noBraco(0.490, -0.006, 0.006), 0.020, 0.024, [0, -0.6, 1], { k: K, ...m('antebraco') }),
  ventre(noBraco(0.285, 0.008, -0.014), noBraco(0.500, 0.004, -0.006), 0.020, 0.021, [0, 0.3, -1], { k: K, ...m('antebraco') }),
  // trapézio e meio das costas
  ventre([0.022, 1.575, -0.040], [0.150, 1.478, -0.028], 0.036, 0.022, [0.2, 0.8, -0.6], { k: 0.022, ...m('trapezio') }),
  ventre([0.004, 1.455, -0.088], [0.150, 1.462, -0.055], 0.042, 0.020, [0, 0.2, -1], { k: 0.014, ...m('trapezio') }),
  ventre([0.010, 1.235, -0.100], [0.090, 1.425, -0.090], 0.030, 0.014, [0.1, 0, -1], { k: 0.012, ...m('trapezio') }),
  ventre([0.075, 1.375, -0.090], [0.205, 1.418, -0.038], 0.032, 0.020, [0.3, 0, -1], { k: K, ...m('costas_meio') }),
  ventre([0.080, 1.335, -0.088], [0.200, 1.392, -0.036], 0.024, 0.018, [0.4, -0.2, -1], { k: K, ...m('costas_meio') }),
  // dorsal
  ventre([0.046, 1.135, -0.066], [0.152, 1.360, -0.062], 0.054, 0.022, [0.5, -0.1, -1], { k: 0.014, ...m('dorsal') }),
  ventre([0.085, 1.150, -0.045], [0.188, 1.385, -0.028], 0.040, 0.026, [1, -0.2, -0.7], { k: 0.012, ...m('dorsal') }),
  // eretores da espinha
  ventre([0.030, 0.985, -0.078], [0.034, 1.235, -0.088], 0.024, 0.024, [0, 0, -1], { k: 0.014, ...m('lombar') }),
  // abdômen
  elipsoide([0.031, 1.258, 0.070], [0.033, 0.029, 0.019], { k: 0.014, ...m('abdomen') }),
  elipsoide([0.031, 1.203, 0.073], [0.033, 0.031, 0.017], { k: 0.013, ...m('abdomen') }),
  elipsoide([0.031, 1.145, 0.074], [0.033, 0.032, 0.017], { k: 0.013, ...m('abdomen') }),
  elipsoide([0.030, 1.055, 0.072], [0.035, 0.070, 0.021], { k: 0.013, ...m('abdomen') }),
  // oblíquos e serrátil
  ventre([0.110, 1.215, 0.022], [0.108, 1.010, 0.032], 0.044, 0.024, [1, 0, 0.7], { k: 0.014, ...m('obliquos') }),
  ventre([0.095, 1.262, 0.062], [0.140, 1.300, 0.008], 0.017, 0.010, [1, 0, 0.8], { k: 0.016, ...m('obliquos') }),
  ventre([0.092, 1.230, 0.058], [0.136, 1.268, 0.006], 0.017, 0.010, [1, 0, 0.8], { k: 0.016, ...m('obliquos') }),
  // glúteos
  ventre([0.030, 0.990, -0.062], [0.128, 0.860, -0.048], 0.066, 0.054, [0.2, 0, -1], { k: 0.016, ...m('gluteo') }),
  ventre([0.100, 1.020, -0.028], [0.150, 0.915, -0.008], 0.042, 0.024, [1, 0.2, -0.3], { k: 0.016, ...m('gluteo') }),
  // quadríceps
  ventre([0.106, 0.915, 0.046], [0.110, 0.560, 0.042], 0.034, 0.038, [0, 0, 1], { k: 0.014, ...m('quadriceps') }),
  ventre([0.148, 0.880, 0.014], [0.140, 0.540, 0.022], 0.040, 0.036, [1, 0, 0.6], { k: 0.011, ...m('quadriceps') }),
  ventre([0.074, 0.760, 0.034], [0.078, 0.520, 0.030], 0.031, 0.033, [-0.6, 0, 1], { k: 0.011, ...m('quadriceps') }),
  // posteriores e adutores
  ventre([0.112, 0.870, -0.046], [0.136, 0.500, -0.022], 0.034, 0.042, [0.3, 0, -1], { k: 0.012, ...m('posterior') }),
  ventre([0.070, 0.870, -0.046], [0.080, 0.490, -0.022], 0.033, 0.042, [-0.3, 0, -1], { k: 0.010, ...m('posterior') }),
  ventre([0.040, 0.900, 0.004], [0.070, 0.640, 0.004], 0.036, 0.030, [-1, 0, 0.2], { k: 0.014, ...m('adutores') }),
  // panturrilha
  ventre([0.086, 0.490, -0.028], [0.092, 0.265, -0.028], 0.032, 0.042, [-0.3, 0, -1], { k: 0.012, ...m('panturrilha') }),
  ventre([0.131, 0.485, -0.028], [0.131, 0.285, -0.028], 0.030, 0.038, [0.3, 0, -1], { k: 0.008, ...m('panturrilha') }),
  ventre([0.112, 0.380, -0.012], [0.112, 0.160, -0.020], 0.036, 0.026, [0, 0, -1], { k: 0.010, ...m('panturrilha') }),
  ventre([0.122, 0.460, 0.016], [0.114, 0.190, 0.004], 0.020, 0.022, [0.3, 0, 1], { k: 0.012, ...m('tibial') }),
];

export const PRIMS_CORPO = [...base, ...musculos];
export const PRIMS_MUSCULOS = musculos;

export const NOMES_MUSCULOS = {
  peitoral: 'Peitoral', deltoide_ant: 'Deltoide anterior', deltoide_lat: 'Deltoide lateral', deltoide_post: 'Deltoide posterior',
  biceps: 'Bíceps', triceps: 'Tríceps', antebraco: 'Antebraço', trapezio: 'Trapézio', costas_meio: 'Redondo e infraespinhal',
  dorsal: 'Dorsal', lombar: 'Lombar', abdomen: 'Abdômen', obliquos: 'Oblíquos', gluteo: 'Glúteos', quadriceps: 'Quadríceps',
  posterior: 'Posterior de coxa', adutores: 'Adutores', panturrilha: 'Panturrilha', tibial: 'Tibial',
};

// ---------------------------------------------------------------- mãos (luva) — sistema local:
// Y = punho→dedos, Z = palma, X = oposto ao polegar (mão esquerda). Barra passa em PEGADA.
export const PEGADA = [0, 0.088, 0.031];

export function primsMao(aberta) {
  const g = 0.0098;
  const p = [
    cone([0, -0.030, 0], [0, 0.012, 0], 0.0285, 0.0270, { k: 0 }),           // punho da luva
    cone([-0.026, 0.030, 0.000], [-0.024, 0.076, 0.000], 0.0150, 0.0135, { k: 0.02 }),
    cone([0.024, 0.030, 0.000], [0.026, 0.072, 0.000], 0.0145, 0.0125, { k: 0.03 }),
    cone([0.000, 0.022, 0.002], [0.000, 0.076, 0.000], 0.0170, 0.0140, { k: 0.03 }),
    elipsoide([-0.024, 0.032, 0.012], [0.015, 0.026, 0.014], { k: 0.014 }),   // base do polegar
  ];
  const dedos = [[-0.031, 0.000, 1], [-0.0105, 0.004, 1.08], [0.0100, 0.001, 1.02], [0.0295, -0.007, 0.84]];
  for (const [x, dy, f] of dedos) {
    if (aberta) {
      const ab = x * 0.35;
      p.push(cone([x, 0.078 + dy, 0.0], [x + ab * 0.5, 0.118 * f + 0.004, 0.004], g + 0.001, g, { k: 0.007 }));
      p.push(cone([x + ab * 0.5, 0.118 * f + 0.004, 0.004], [x + ab, 0.166 * f, 0.007], g, g * 0.86, { k: 0.004 }));
    } else {
      const c = [PEGADA[1], PEGADA[2]], r = 0.0145 + g;
      const pt = (a, rr = r) => [x, c[0] + Math.cos(a) * rr * (0.94 + 0.06 * f), c[1] + Math.sin(a) * rr];
      p.push(cone([x, 0.080 + dy * 0.6, 0.001], pt(-0.35, r + 0.004), g + 0.0016, g + 0.0008, { k: 0.007 }));
      p.push(cone(pt(-0.35, r + 0.004), pt(1.05, r + 0.002), g + 0.0008, g + 0.0002, { k: 0.003 }));
      p.push(cone(pt(1.05, r + 0.002), pt(2.35), g + 0.0002, g * 0.92, { k: 0.003 }));
    }
  }
  if (aberta) {
    p.push(cone([-0.030, 0.034, 0.010], [-0.054, 0.066, 0.014], 0.0135, 0.0110, { k: 0.012 }));
    p.push(cone([-0.054, 0.066, 0.014], [-0.066, 0.098, 0.014], 0.0110, 0.0092, { k: 0.004 }));
  } else {
    p.push(cone([-0.030, 0.034, 0.012], [-0.044, 0.054, 0.034], 0.0135, 0.0115, { k: 0.012 }));
    p.push(cone([-0.044, 0.054, 0.034], [-0.034, 0.074, 0.060], 0.0115, 0.0102, { k: 0.004 }));
    p.push(cone([-0.034, 0.074, 0.060], [-0.010, 0.086, 0.066], 0.0102, 0.0090, { k: 0.004 }));
  }
  return p;
}

// ---------------------------------------------------------------- tênis — coordenadas de repouso do lado esquerdo
export function primsTenis() {
  const x = J.tornozelo[0];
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

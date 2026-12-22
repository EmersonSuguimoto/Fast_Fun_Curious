// Estúdio virtual: cenário, luz, câmera com enquadramento automático e linha do tempo do vídeo.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Manequim } from './manequim.js';
import { MAT } from './equipamentos.js';
import { GRUPOS, buscar } from './exercicios/index.js';
import { FORMATOS, areaLivre, carregarFontes, desenharLegenda } from './legenda.js';

const G = Math.PI / 180, FOV = 24, ABRIR = 0.9; // ABRIR: segundos para a pele se abrir na tomada de foco
export const MODOS_MUSCULO = ['auto', 'corpo', 'pele'];
const suave5 = (x) => x * x * x * (x * (x * 6 - 15) + 10);

export class Estudio {
  /** `manequim`: homem | mulher. `musculos`: auto (só os trabalhados; corpo todo na tomada de foco), corpo (sempre tudo) ou pele (nunca). */
  static async criar(op = {}) {
    await carregarFontes();
    const e = new Estudio(op); await e.trocarManequim(op.manequim ?? 'homem');
    return e;
  }

  constructor({ canvas, formato = 'vertical', escala = 1, reps = 6, legenda = true, musculos = 'auto' } = {}) {
    this.canvas = canvas ?? document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.0;
    this.cena = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(this.r);
    this.cena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.cena.environmentIntensity = 0.34;
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
    this.reps = reps; this.legenda = legenda; this.pecas = new THREE.Group(); this.cena.add(this.pecas);
    this._cenario(); this._luzes();
    this.musculos = musculos; this.prontos = {};
    this.formatar(formato, escala);
  }

  async trocarManequim(modelo) {
    const m = await (this.prontos[modelo] ??= Manequim.criar(modelo));
    if (this.manequim) this.cena.remove(this.manequim.raiz);
    this.manequim = m; this.cena.add(m.raiz);
    if (this.ex) this.carregar(this.ex.id);
  }

  formatar(formato, escala = this.escala ?? 1) {
    this.formato = formato; this.escala = escala;
    const f = FORMATOS[formato], par = (v) => Math.round(v * escala / 2) * 2;
    this.canvas.width = par(f.w); this.canvas.height = par(f.h);
    this.r.setPixelRatio(1); this.r.setSize(this.canvas.width, this.canvas.height, false);
    this.camera.aspect = f.w / f.h;
    if (this.ex) this._planejarTomadas();
  }

  _cenario() {
    // fundo infinito: disco de piso que sobe em curva até a parede
    const p = [], R = 22, curva = 6, y0 = -0.06;
    for (let i = 0; i <= 24; i++) p.push(new THREE.Vector2(Math.max(0.001, (R - curva) * i / 24), y0));
    for (let i = 1; i <= 16; i++) { const a = i / 16 * Math.PI / 2; p.push(new THREE.Vector2(R - curva + Math.sin(a) * curva, y0 + (1 - Math.cos(a)) * curva)); }
    p.push(new THREE.Vector2(R, 20));
    const g = new THREE.LatheGeometry(p, 96);
    this.matFundo = new THREE.MeshLambertMaterial({ color: 0x445566, side: THREE.BackSide });
    this.matFundo.onBeforeCompile = (s) => { // brilho no centro do piso, escurecendo para as bordas e para o alto
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;')
        .replace('#include <color_fragment>', 'float rr = length(vP.xz); diffuseColor.rgb *= mix(1.22, 0.60, smoothstep(1.0, 13.0, rr)) * mix(1.0, 0.62, smoothstep(1.0, 11.0, vP.y));');
    };
    const f = new THREE.Mesh(g, this.matFundo); f.receiveShadow = true; f.renderOrder = 10; this.cena.add(f); // por último: só pinta o que ficou descoberto
    // plataforma
    this.matPiso = new THREE.MeshLambertMaterial({ color: 0x222831 });
    const d = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.62, 0.06, 128), this.matPiso); d.position.y = -0.03; d.receiveShadow = true; d.renderOrder = 9;
    const anel = new THREE.Mesh(new THREE.TorusGeometry(1.565, 0.006, 8, 160), this.matAnel = new THREE.MeshBasicMaterial()); anel.rotation.x = Math.PI / 2; anel.position.y = 0.0005; anel.scale.z = 0.3;
    this.cena.add(d, anel);
  }

  _luzes() {
    const chave = new THREE.DirectionalLight(0xfff4e6, 2.5); chave.castShadow = true;
    chave.shadow.mapSize.set(2048, 2048); chave.shadow.radius = 5; chave.shadow.bias = -0.0004; chave.shadow.normalBias = 0.012;
    Object.assign(chave.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 1, far: 14 });
    const contra = new THREE.DirectionalLight(0xdfeaff, 2.3), lado = new THREE.DirectionalLight(0xe8efff, 0.55);
    this.luz = { chave, contra, lado };
    for (const l of [chave, contra, lado]) { l.target.position.set(0, 0.9, 0); this.cena.add(l, l.target); }
  }

  _iluminar(az) {
    const pos = (l, a, el, d) => { a = (az + a) * G; el *= G; l.position.set(Math.sin(a) * Math.cos(el) * d, Math.sin(el) * d + 0.9, Math.cos(a) * Math.cos(el) * d); };
    pos(this.luz.chave, -42, 48, 6); pos(this.luz.contra, 155, 34, 6); pos(this.luz.lado, 62, 14, 6);
  }

  /** Troca o exercício em cena. */
  carregar(id) {
    const ex = this.ex = buscar(id), gr = this.grupo = GRUPOS[ex.grupo];
    this.pecas.clear();
    this.partes = ex.montar();
    Object.values(this.partes).forEach((p) => this.pecas.add(p));
    this.manequim.ativar(ex.primarios, ex.secundarios);
    const cor = new THREE.Color(gr.fundo), dest = new THREE.Color(gr.destaque);
    const cinza = new THREE.Color().setScalar((cor.r + cor.g + cor.b) / 3); // luz ambiente do estúdio, levemente neutra
    this.matFundo.color.copy(cor).lerp(cinza, 0.12); this.matFundo.emissive.copy(cor).lerp(cinza, 0.55).multiplyScalar(0.20);
    this.matPiso.color.copy(cor).lerp(cinza, 0.30).multiplyScalar(0.34); this.matPiso.emissive.copy(cor).lerp(cinza, 0.55).multiplyScalar(0.16); MAT.destaque.color.copy(dest); this.matAnel.color.copy(cor).lerp(dest, 0.30);
    this.manequim.uni.uFaixa.value.copy(dest);
    const t = ex.tempo; this.durRep = t.ida + t.pausaFim + t.volta + t.pausaInicio;
    this._planejarTomadas();
    return { id, nome: ex.nome, duracao: this.duracao };
  }

  get duracao() { return this.durRep * this.reps; }

  /** Estado da repetição no instante t: contração c∈[0,1], esforço e fase. */
  _fase(t) {
    const e = this.ex.tempo, rep = Math.min(this.reps - 1, Math.floor(t / this.durRep));
    let x = t - rep * this.durRep, c, ida = true, forca = 0;
    if (x < e.ida) { c = suave5(x / e.ida); forca = this.ex.forca === 'ida' ? Math.sin(Math.PI * Math.min(1, x / e.ida * 0.9)) : 0.25; }
    else if ((x -= e.ida) < e.pausaFim) { c = 1; forca = 0.7; }
    else if ((x -= e.pausaFim) < e.volta) { c = 1 - suave5(x / e.volta); ida = false; forca = this.ex.forca === 'volta' ? Math.sin(Math.PI * Math.min(1, x / e.volta * 0.9)) : 0.25; }
    else { c = 0; ida = false; forca = 0.15; }
    return { c, rep, fase: this.ex.fases[ida ? 0 : 1], forca };
  }

  _posar(c, esforco) {
    const r = this.manequim.posar(this.ex.pose(c, this.manequim.esq), esforco);
    this.ex.animar?.(c, this.partes, r, this.manequim.esq);
    return r;
  }

  _pontosCorpo() {
    const pts = [], { J, corpo: { M } } = this.manequim.esq;
    for (const c of [0, 0.25, 0.5, 0.75, 1]) {
      const r = this._posar(c, 0);
      pts.push(r.ponto('cabeca', [0, M.topo, -0.02]), r.ponto('cabeca', [0, 1.66, 0.09]), r.ponto('torax', [0, 1.35, 0.1]), r.ponto('torax', [0, 1.35, -0.1]), r.ponto('pelve', [0, 0.95, -0.12]));
      for (const l of ['E', 'D']) {
        const s = l === 'E' ? 1 : -1;
        pts.push(r.pegadas[l].pos.clone(), r.ossos['cot' + l].p, r.ossos['joe' + l].p, r.ponto('pe' + l, [s * J.bola[0], 0, 0.19]), r.ponto('pe' + l, [s * J.bola[0], 0, -0.08]));
      }
      this.ex.enquadrar?.(c, r).forEach((p) => pts.push(new THREE.Vector3(...p)));
    }
    return pts;
  }

  _pontosMusculo(az) {
    const corpo = this.manequim.corpo, n = corpo.geometry.getAttribute('position').count, pts = [];
    const pos = corpo.geometry.getAttribute('position'), lado = Math.sin(az * G);
    const usar = [];
    for (let i = 0; i < n; i += 23) {
      if (Math.abs(lado) > 0.5 && pos.getX(i) * lado < -0.02) continue;
      if (this.ex.primarios.some((m) => this.manequim.pesosMusculos[m][i] > 0.9)) usar.push(i);
    }
    for (const c of [0, 0.5, 1]) {
      this._posar(c, 0); this.manequim.raiz.updateMatrixWorld(true);
      for (const i of usar) { const v = new THREE.Vector3().fromBufferAttribute(pos, i); corpo.applyBoneTransform(i, v); pts.push(v); }
    }
    return pts;
  }

  /** Acha alvo e distância para que os pontos caibam na área livre do formato. */
  _enquadrar(pts, az, el, folga, distMin) {
    const a = az * G, e = el * G, area = areaLivre(this.ctx, this.formato, this.legenda && this.ex);
    const dir = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    const dirX = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), cima = new THREE.Vector3().crossVectors(dir, dirX);
    const ty = Math.tan(FOV * G / 2), tx = ty * this.camera.aspect;
    const alvo = new THREE.Vector3(); pts.forEach((p) => alvo.add(p)); alvo.divideScalar(pts.length);
    let dist = 5;
    for (let it = 0; it < 14; it++) {
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const p of pts) {
        const q = p.clone().sub(alvo), z = dist - q.dot(dir), x = q.dot(dirX), y = q.dot(cima);
        x0 = Math.min(x0, (x - folga) / z / tx); x1 = Math.max(x1, (x + folga) / z / tx);
        y0 = Math.min(y0, (y - folga) / z / ty); y1 = Math.max(y1, (y + folga) / z / ty);
      }
      const f = Math.max((x1 - x0) / (area.x[1] - area.x[0]), (y1 - y0) / (area.y[1] - area.y[0]));
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      alvo.addScaledVector(dirX, cx * dist * tx).addScaledVector(cima, cy * dist * ty);
      dist = Math.max(distMin, dist * (0.3 + 0.7 * f));
    }
    // o centro da área livre vira deslocamento de lente: a câmera não precisa descer nem inclinar
    return { az, el, alvo, dist, lente: [(area.x[0] + area.x[1]) / 2, (area.y[0] + area.y[1]) / 2] };
  }

  _planejarTomadas() {
    const [v1, v2] = this.ex.vistas, corpo = this._pontosCorpo();
    this.tomadas = [
      this._enquadrar(corpo, v1[0], v1[1], 0.07, 2.4),
      this._enquadrar(corpo, v2[0], v2[1], 0.07, 2.4),
      this._enquadrar(this._pontosMusculo(this.ex.foco[0]), this.ex.foco[0], this.ex.foco[1], 0.10, 2.0),
    ];
  }

  /** Mira a câmera numa tomada (0 geral, 1 lateral, 2 foco no músculo); `u` ∈[0,1] dá o movimento lento. */
  _mirar(i, u) {
    const t = this.tomadas[i], a = (t.az + (u - 0.5) * (i === 2 ? 14 : 11)) * G, e = t.el * G, d = t.dist * (1.02 - 0.04 * u);
    this.camera.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(d).add(t.alvo);
    this.camera.position.y = Math.max(0.15, this.camera.position.y);
    this.camera.lookAt(t.alvo);
    this.camera.updateProjectionMatrix();
    const m = this.camera.projectionMatrix; m.elements[8] = -t.lente[0]; m.elements[9] = -t.lente[1];
    this.camera.projectionMatrixInverse.copy(m).invert();
    this._iluminar(t.az);
  }

  /** Quanto da musculatura interna aparece na tomada `i`, `dt` segundos depois do corte. */
  _revelar(i, dt) {
    const corpo = this.musculos === 'corpo' ? 1 : this.musculos === 'auto' && i === 2 ? suave5(Math.min(1, dt / ABRIR)) : 0;
    this.manequim.revelar({ janela: this.musculos === 'pele' ? 0 : 1, corpo });
  }

  /** Desenha o quadro do instante t (segundos). */
  quadro(t) {
    const f = this._fase(t), n = this.tomadas.length;
    const porTomada = this.reps / n, i = this.reps < n ? Math.min(n - 1, Math.floor(t / this.duracao * n)) : Math.min(n - 1, Math.floor(f.rep / porTomada + 1e-6));
    const ini = this.reps < n ? i * this.duracao / n : Math.ceil(i * porTomada - 1e-6) * this.durRep;
    const fim = this.reps < n ? (i + 1) * this.duracao / n : Math.ceil((i + 1) * porTomada - 1e-6) * this.durRep;
    this._revelar(i, t - ini);
    this._posar(f.c, f.forca);
    this._mirar(i, (t - ini) / (fim - ini));
    this._desenhar({ t, rep: f.rep + 1, reps: this.reps, fase: f.fase, c: f.c, dica: this.ex.dicas[i % this.ex.dicas.length], dicaT: t - ini });
  }

  /** Quadro avulso (folha de contato / conferência): contração e tomada fixas. */
  avulso(c, tomada, comLegenda = false) {
    this._revelar(tomada, 9); this._posar(c, 0.6); this._mirar(tomada, 0.5);
    this._desenhar(comLegenda ? { t: 9, rep: 1, reps: this.reps, fase: this.ex.fases[0], c, dica: this.ex.dicas[tomada], dicaT: 9 } : null);
  }

  _desenhar(q) {
    this.r.render(this.cena, this.camera);
    this.ctx.drawImage(this.r.domElement, 0, 0);
    if (q && this.legenda) desenharLegenda(this.ctx, this.formato, this.ex, this.grupo, q);
  }
}

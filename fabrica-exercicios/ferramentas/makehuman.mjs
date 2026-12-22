// Leitura dos dados abertos do MakeHuman (malha-base, formas e pesos — todos CC0).
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export class MakeHuman {
  constructor(raiz) {
    this.dados = [path.join(raiz, 'makehuman', 'data'), path.join(raiz, 'data')].find((d) => existsSync(path.join(d, '3dobjs', 'base.obj')));
    if (!this.dados) throw new Error(`Não encontrei os dados do MakeHuman em ${raiz}`);
    this.lerMalha();
  }

  lerMalha() {
    const v = [], vt = [], faces = []; let g = '';
    for (const l of readFileSync(path.join(this.dados, '3dobjs', 'base.obj'), 'utf8').split('\n')) {
      const p = l.trim().split(/\s+/);
      if (p[0] === 'v') v.push(+p[1], +p[2], +p[3]);
      else if (p[0] === 'vt') vt.push([+p[1], +p[2]]);
      else if (p[0] === 'g') g = p[1];
      else if (p[0] === 'f') { const c = p.slice(1).map((x) => x.split('/').map((n) => +n - 1)); faces.push({ g, v: c.map((x) => x[0]), t: c.map((x) => x[1]) }); }
    }
    this.v0 = Float64Array.from(v); this.vt = vt; this.faces = faces;
    this.grupos = {}; for (const f of faces) (this.grupos[f.g] ??= []).push(f);
  }

  /** Soma formas à malha-base: { 'caminho/do/alvo': peso }. Alvo inexistente = forma neutra. */
  formar(alvos) {
    const v = this.v0.slice();
    for (const [nome, peso] of Object.entries(alvos)) {
      const arq = path.join(this.dados, 'targets', `${nome}.target`);
      if (!existsSync(arq)) throw new Error(`Forma inexistente: ${nome}`);
      for (const l of readFileSync(arq, 'utf8').split('\n')) {
        if (!l || l[0] === '#') continue;
        const [i, x, y, z] = l.trim().split(/\s+/).map(Number);
        v[i * 3] += x * peso; v[i * 3 + 1] += y * peso; v[i * 3 + 2] += z * peso;
      }
    }
    return v;
  }

  /** Centro de um cubo de articulação (joint-*). */
  junta(v, nome) {
    const ids = [...new Set(this.grupos[`joint-${nome}`].flatMap((f) => f.v))];
    return [0, 1, 2].map((k) => ids.reduce((s, i) => s + v[i * 3 + k], 0) / ids.length);
  }

  pesos() { return JSON.parse(readFileSync(path.join(this.dados, 'rigs', 'default_weights.mhw'), 'utf8')).weights; }
  caminho(...p) { return path.join(this.dados, ...p); }
}

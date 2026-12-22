// Arquivo binário simples: cabeçalho JSON + vetores numéricos. Leitura em src/pacote.js.
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

export function gravarPacote(arq, vetores) {
  const cab = {}, partes = []; let pos = 0;
  for (const [nome, v] of Object.entries(vetores)) {
    cab[nome] = [v.constructor.name, pos, v.length];
    const b = Buffer.from(v.buffer, v.byteOffset, v.byteLength), folga = (8 - (b.length % 8)) % 8;
    partes.push(b, Buffer.alloc(folga)); pos += b.length + folga;
  }
  let j = Buffer.from(JSON.stringify(cab)); j = Buffer.concat([j, Buffer.alloc((8 - ((j.length + 4) % 8)) % 8, 32)]);
  const n = Buffer.alloc(4); n.writeUInt32LE(j.length);
  writeFileSync(arq, Buffer.concat([n, j, ...partes]));
}

/** PNG RGB de 8 bits, sem dependências. */
export function gravarPNG(arq, larg, alt, rgb) {
  const linhas = Buffer.alloc((larg * 3 + 1) * alt);
  for (let y = 0; y < alt; y++) { // filtro "Sub": cada byte menos o pixel anterior
    const o = y * (larg * 3 + 1); linhas[o] = 1;
    for (let x = 0; x < larg * 3; x++) linhas[o + 1 + x] = rgb[y * larg * 3 + x] - (x >= 3 ? rgb[y * larg * 3 + x - 3] : 0);
  }
  const bloco = (tipo, dados) => {
    const t = Buffer.concat([Buffer.from(tipo), dados]), l = Buffer.alloc(4), c = Buffer.alloc(4);
    l.writeUInt32BE(dados.length); c.writeUInt32BE(crc32(t)); return Buffer.concat([l, t, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(larg, 0); ihdr.writeUInt32BE(alt, 4); ihdr[8] = 8; ihdr[9] = 2;
  writeFileSync(arq, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', ihdr), bloco('IDAT', deflateSync(linhas, { level: 9 })), bloco('IEND', Buffer.alloc(0))]));
}

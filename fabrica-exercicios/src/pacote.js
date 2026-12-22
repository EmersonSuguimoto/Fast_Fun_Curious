// Leitura dos arquivos de modelos/ (gravados por ferramentas/pacote.mjs).
const TIPOS = { Float32Array, Uint8Array, Uint16Array, Uint32Array };

export function lerPacote(buffer) {
  const n = new DataView(buffer).getUint32(0, true), cab = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n)));
  return Object.fromEntries(Object.entries(cab).map(([nome, [tipo, ini, comp]]) => [nome, new TIPOS[tipo](buffer, 4 + n + ini, comp)]));
}
export async function buscarPacote(nome) {
  const r = await fetch(`/modelos/${nome}.bin`);
  if (!r.ok) throw new Error(`Não encontrei modelos/${nome}.bin`);
  return lerPacote(await r.arrayBuffer());
}

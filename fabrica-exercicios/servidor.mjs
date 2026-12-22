// Servidor estático mínimo (sem dependências) para o preview e para o render.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };

export function iniciarServidor(porta = 0) {
  const srv = http.createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p === '/') p = '/index.html';
      const arq = path.join(RAIZ, p);
      if (!arq.startsWith(RAIZ + path.sep)) throw new Error('fora da raiz');
      const dados = await readFile(arq);
      res.writeHead(200, { 'content-type': TIPOS[path.extname(arq)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(dados);
    } catch { res.writeHead(404); res.end('não encontrado'); }
  });
  return new Promise((ok, erro) => { srv.once('error', erro); srv.listen(porta, '127.0.0.1', () => ok({ srv, url: `http://127.0.0.1:${srv.address().port}` })); });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const porta = Number(process.env.PORTA ?? 5173);
  const { url } = await iniciarServidor(porta);
  console.log(`Estúdio aberto em ${url}  (Ctrl+C para sair)`);
}

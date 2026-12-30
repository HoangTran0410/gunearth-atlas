#!/usr/bin/env node
/** npm run view: the playground at http://localhost:4173. Only this computer can reach it. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { ROOT } from './files.mjs';

const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.json': 'application/json', '.css': 'text/css', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const port = Number(process.env.PORT) || 4173;
createServer(async (q, r) => {
  let p = '';
  try { p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); } catch { r.writeHead(400).end(); return; }
  if (p === '/') { r.writeHead(302, { location: '/viewer/' }).end(); return; }
  if (p.endsWith(sep)) p += 'index.html';
  const path = join(ROOT, p);
  if (!path.startsWith(ROOT) || !TYPE[extname(path)] || /[\\/]\./.test(p)) { r.writeHead(404).end(); return; }
  try {
    const b = await readFile(path);
    r.writeHead(200, { 'content-type': TYPE[extname(path)] + '; charset=utf-8', 'cache-control': 'no-store' }).end(b);
  } catch { r.writeHead(404).end(); }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));

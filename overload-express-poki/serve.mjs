import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const isPitch = process.argv.includes('--pitch');
const isDist = process.argv.includes('--dist');
const BASE = isPitch ? path.join(ROOT, 'dist-pitch') : (isDist ? path.join(ROOT, 'dist') : ROOT);
const PORT = process.env.PORT !== undefined ? Number(process.env.PORT) : 4173;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const full = path.resolve(BASE, rel);
    if (!full.startsWith(BASE)) { res.writeHead(403); res.end('Forbidden'); return; }
    const data = await fs.readFile(full);
    const ext = path.extname(full);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  const addr = server.address();
  const mode = isPitch ? 'Poki Pitch' : (isDist ? 'Poki Dist' : 'Poki Dev');
  console.log(`Overload Express (${mode}) running at http://127.0.0.1:${addr.port}/`);
});

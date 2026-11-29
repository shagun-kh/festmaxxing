// Optional self-hosted server (and local dev API): serves the built app from dist/
// and the same /api handlers Vercel runs. Usage: npm run build && node server.mjs
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import { SECURITY_HEADERS } from './lib/guard.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
if (fs.existsSync(path.join(dir, '.env'))) for (const line of fs.readFileSync(path.join(dir, '.env'), 'utf8').split('\n')) { const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }
if (!process.env.KV_REST_API_URL && !process.env.UPSTASH_REDIS_REST_URL && !process.env.STATE_FILE) process.env.STATE_FILE = path.join(dir, '.data', 'state.json');
const handlers = { '/api/chat': (await import('./api/chat.js')).default, '/api/state': (await import('./api/state.js')).default };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
  const h = handlers[u.pathname];
  if (h) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString();
    try { req.body = raw ? JSON.parse(raw) : {}; } catch { req.body = {}; }
    res.status = (c) => { res.statusCode = c; return res; };
    res.json = (o) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
    return h(req, res);
  }
  let f = path.join(dir, 'dist', decodeURIComponent(u.pathname));
  if (!f.startsWith(path.join(dir, 'dist')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, 'dist', 'index.html');
  res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(res);
}).listen(process.env.PORT || 3000, () => console.log(`Growth Command Center on http://localhost:${process.env.PORT || 3000}`));

// Локальная разработка с ПОЛНОЙ имитацией Cloudflare Pages: защита материалов + серверный API + база.
// База — файл .data/db.json (вместо Cloudflare D1). Запуск: npm run dev → http://localhost:8888
// Админ-панель: http://localhost:8888/admin/  (пароль — переменная ADMIN_PASSWORD, по умолчанию для разработки ниже)
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { randomBytes } from 'node:crypto';

process.env.CN_LOCAL_DB ||= new URL('../.data/db.json', import.meta.url).pathname;
process.env.SESSION_SECRET ||= 'dev-only-secret-' + randomBytes(24).toString('hex');
process.env.ADMIN_PASSWORD ||= 'dev-admin-password';

const { MemoryStore } = await import('./memory-store.mjs');
globalThis.__CN_DB__ = new MemoryStore(process.env.CN_LOCAL_DB === 'memory' ? null : process.env.CN_LOCAL_DB);
const { default: api } = await import('../server/api.mjs');
const { gate } = await import('../server/gate.mjs');
const ROOT = new URL('../public/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.json': 'application/json', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.txt': 'text/plain' };

async function staticFile(pathname) {
  let p = decodeURIComponent(pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = normalize(join(ROOT, p));
  if (!file.startsWith(ROOT)) return new Response('Forbidden', { status: 403 });
  let st = await stat(file).catch(() => null);
  if (st?.isDirectory()) return new Response(null, { status: 301, headers: { Location: pathname + '/' } });
  if (!st?.isFile()) return new Response('Not found', { status: 404 });
  return new Response(await readFile(file), { headers: { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' } });
}

export async function handle(req) {
  const url = new URL(req.url);
  if (url.pathname.startsWith('/api/')) return api(req, { ip: req.headers.get('x-test-ip') || '127.0.0.1' });
  return gate(req, () => staticFile(url.pathname));
}

export function start(port = Number(process.env.PORT) || 8888) {
  const srv = createServer(async (nreq, nres) => {
    try {
      const chunks = []; for await (const c of nreq) chunks.push(c);
      const headers = new Headers(); for (const [k, v] of Object.entries(nreq.headers)) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
      const req = new Request(`http://${nreq.headers.host}${nreq.url}`, { method: nreq.method, headers, body: ['GET', 'HEAD'].includes(nreq.method) ? undefined : Buffer.concat(chunks) });
      const res = await handle(req);
      const h = {}; res.headers.forEach((v, k) => { if (k !== 'set-cookie') h[k] = v; });
      const sc = res.headers.getSetCookie?.() || []; if (sc.length) h['set-cookie'] = sc;
      nres.writeHead(res.status, h); nres.end(Buffer.from(await res.arrayBuffer()));
    } catch (e) { console.error(e); nres.writeHead(500).end(String(e)); }
  });
  return new Promise((r) => srv.listen(port, () => r(srv)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.env.CN_DEV_RATES ||= '1'; // тестовые курсы, помечены в результате
  await start();
  console.log(`CN LOGISTICS — локальный сервер: http://localhost:${process.env.PORT || 8888}`);
  console.log(`Админ-панель: http://localhost:${process.env.PORT || 8888}/admin/   пароль: ${process.env.ADMIN_PASSWORD}`);
  console.log(`База данных: ${process.env.CN_LOCAL_DB}`);
}

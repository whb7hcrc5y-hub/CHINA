// Edge Function: закрывает ВСЕ платные материалы (страницы курса, тексты уроков,
// изображения, PDF-памятки, видеофайлы) до входа в аккаунт с активным доступом.
// Проверяет подписанный короткоживущий токен (cn_at) — без обращения к базе.
// Если токен истёк, браузер отправляется на /api/refresh, где сервер заново
// проверяет в базе сессию, блокировку и срок доступа.
import { C, readCookie, verifyAccess } from '../lib/tokens.mjs';

export default async (request, context) => {
  const ok = await verifyAccess(readCookie(request.headers.get('cookie'), C.access));
  if (ok) {
    const res = await context.next();
    const out = new Response(res.body, res);
    out.headers.set('Cache-Control', 'private, no-store');
    out.headers.set('X-Robots-Tag', 'noindex');
    return out;
  }
  const url = new URL(request.url);
  const accept = request.headers.get('accept') || '';
  if (request.method === 'GET' && accept.includes('text/html')) {
    const next = encodeURIComponent(url.pathname + url.search);
    return new Response(null, { status: 302, headers: { Location: `/api/refresh?next=${next}`, 'Cache-Control': 'no-store' } });
  }
  return new Response('Unauthorized', { status: 401, headers: { 'Cache-Control': 'no-store' } });
};

export const config = {
  path: '/*',
  excludedPath: ['/login', '/login/*', '/account', '/account/*', '/admin', '/admin/*', '/shared/*', '/api/*', '/assets/fonts/*', '/favicon.svg', '/robots.txt'],
};

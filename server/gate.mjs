// Проверка доступа ко ВСЕМ платным материалам (страницы курса, тексты уроков,
// изображения, PDF-памятки, видеофайлы). Выполняется на каждом запросе к ним
// (Cloudflare Pages: functions/_middleware.js). Проверяет подписанный короткоживущий
// токен cn_at без обращения к базе. Если токен истёк — браузер идёт на /api/refresh,
// где сервер заново проверяет в базе сессию, блокировку и срок доступа.
import { C, readCookie, verifyAccess } from './tokens.mjs';

// Открытые пути (оболочки страниц входа без платного содержания, шрифты, API)
export const PUBLIC_PATHS = ['/login', '/login/*', '/account', '/account/*', '/admin', '/admin/*', '/shared/*', '/api/*', '/assets/fonts/*', '/favicon.svg', '/robots.txt'];
const RX = PUBLIC_PATHS.map((p) => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'));
export const isPublic = (path) => RX.some((r) => r.test(path));

export async function gate(request, next) {
  const url = new URL(request.url);
  if (isPublic(url.pathname)) return next();
  const ok = await verifyAccess(readCookie(request.headers.get('cookie'), C.access));
  if (ok) {
    const res = await next();
    const out = new Response(res.body, res);
    const html = (out.headers.get('content-type') || '').includes('text/html');
    // HTML не кешируем; скрипты, стили, картинки, PDF — только в браузере ученика на 10 минут (меньше запросов к серверу)
    out.headers.set('Cache-Control', html ? 'private, no-store' : 'private, max-age=600');
    out.headers.set('X-Robots-Tag', 'noindex');
    return out;
  }
  const accept = request.headers.get('accept') || '';
  if (request.method === 'GET' && accept.includes('text/html')) {
    const nextUrl = encodeURIComponent(url.pathname + url.search);
    return new Response(null, { status: 302, headers: { Location: `/api/refresh?next=${nextUrl}`, 'Cache-Control': 'no-store' } });
  }
  return new Response('Unauthorized', { status: 401, headers: { 'Cache-Control': 'no-store' } });
}

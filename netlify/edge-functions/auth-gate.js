// Edge Function: закрывает ВСЕ файлы сайта (страницы, скрипты, уроки, памятки, PDF)
// до успешного входа. Открыты только страница входа и её ресурсы.
import { COOKIE_NAME, readCookie, verifyToken } from '../lib/session.mjs';

export default async (request, context) => {
  const env = {
    COURSE_PASSWORD: Netlify.env.get('COURSE_PASSWORD'),
    SESSION_SECRET: Netlify.env.get('SESSION_SECRET'),
  };
  const token = readCookie(request.headers.get('cookie'), COOKIE_NAME);
  if (await verifyToken(token, env)) {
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
    return new Response(null, { status: 302, headers: { Location: `/login/?next=${next}`, 'Cache-Control': 'no-store' } });
  }
  return new Response('Unauthorized', { status: 401, headers: { 'Cache-Control': 'no-store' } });
};

export const config = {
  path: '/*',
  excludedPath: ['/login', '/login/*', '/api/*', '/assets/fonts/*', '/favicon.svg', '/robots.txt'],
};

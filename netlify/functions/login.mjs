// POST /api/login — проверка общего пароля учеников на сервере.
// Пароль задаётся переменной окружения COURSE_PASSWORD в настройках Netlify.
import { checkPassword, createToken, sessionCookie, safeNext } from '../lib/session.mjs';

const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });

export default async (req) => {
  if (req.method !== 'POST') return json(405, { ok: false, error: 'method' });
  const env = { COURSE_PASSWORD: process.env.COURSE_PASSWORD, SESSION_SECRET: process.env.SESSION_SECRET };
  if (!env.COURSE_PASSWORD) {
    return json(503, { ok: false, error: 'not_configured', message: 'Доступ к курсу ещё не настроен администратором.' });
  }
  let body = {};
  try {
    const type = req.headers.get('content-type') || '';
    body = type.includes('application/json') ? await req.json() : Object.fromEntries(await req.formData());
  } catch { body = {}; }

  const password = typeof body.password === 'string' ? body.password.slice(0, 200) : '';
  const ok = await checkPassword(password, env);
  if (!ok) {
    // Небольшая задержка замедляет подбор пароля.
    await new Promise((r) => setTimeout(r, 700));
    return json(401, { ok: false, error: 'invalid', message: 'Неверный пароль. Проверьте раскладку и попробуйте ещё раз.' });
  }
  const secure = new URL(req.url).protocol === 'https:';
  const token = await createToken(env);
  return json(200, { ok: true, next: safeNext(body.next) }, { 'Set-Cookie': sessionCookie(token, secure) });
};

export const config = { path: '/api/login' };

// Общая логика сессий для Netlify Function (Node) и Edge Function (Deno).
// Используется только Web Crypto API — работает в обеих средах.
//
// Формат cookie:  cn_session=<expiresUnix>.<hmacBase64url>
// Подпись: HMAC-SHA256(key, "v1.<expires>"), где key = SESSION_SECRET + "|" + COURSE_PASSWORD.
// Поэтому смена пароля автоматически завершает все старые сессии.

export const COOKIE_NAME = 'cn_session';
export const SESSION_DAYS = 30;

const enc = new TextEncoder();

function b64url(buf) {
  let s = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hmac(keyStr, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(keyStr), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

/** Сравнение строк за постоянное время (длины уже одинаковые у HMAC). */
export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function signingKey(env) {
  const pw = env.COURSE_PASSWORD;
  if (!pw) return null;
  return `${env.SESSION_SECRET || ''}|${pw}`;
}

/** Проверка пароля: сравниваем HMAC обоих значений, чтобы не зависеть от длины. */
export async function checkPassword(input, env) {
  const pw = env.COURSE_PASSWORD;
  if (!pw || typeof input !== 'string' || !input) return false;
  const salt = 'pw-check|' + (env.SESSION_SECRET || '');
  const [a, b] = await Promise.all([hmac(salt, input), hmac(salt, pw)]);
  return safeEqual(a, b);
}

export async function createToken(env, nowSec = Math.floor(Date.now() / 1000)) {
  const key = signingKey(env);
  if (!key) throw new Error('COURSE_PASSWORD is not set');
  const exp = nowSec + SESSION_DAYS * 86400;
  return `${exp}.${await hmac(key, 'v1.' + exp)}`;
}

export async function verifyToken(token, env, nowSec = Math.floor(Date.now() / 1000)) {
  const key = signingKey(env);
  if (!key || typeof token !== 'string') return false;
  const m = /^(\d{9,12})\.([A-Za-z0-9_-]{20,})$/.exec(token);
  if (!m) return false;
  const exp = Number(m[1]);
  if (!(exp > nowSec)) return false;
  return safeEqual(await hmac(key, 'v1.' + exp), m[2]);
}

export function readCookie(header, name = COOKIE_NAME) {
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

export function sessionCookie(token, secure = true) {
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure ? '; Secure' : ''}`;
}

export function clearCookie(secure = true) {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;
}

/** Разрешаем редирект только на внутренние пути сайта. */
export function safeNext(next) {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  if (next.startsWith('/login') || next.startsWith('/api/')) return '/';
  return next.slice(0, 500);
}

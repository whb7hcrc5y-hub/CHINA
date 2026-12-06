// Короткоживущий токен доступа (cookie cn_at). Проверяется edge-функцией на КАЖДОМ
// запросе к материалам без обращения к базе: подпись HMAC + срок.
// Обновляется сервером (/api/me, /api/refresh) не реже чем раз в ACCESS_TTL — при этом
// сервер заново проверяет в базе блокировку, отзыв и срок доступа.
import { hmac, safeEqual, b64url, fromB64url } from './crypto.mjs';

export const ACCESS_TTL = 15 * 60;          // 15 минут
export const SESSION_TTL = 30 * 24 * 3600;  // 30 дней (cookie cn_rt, хранится в базе)
export const ADMIN_TTL = 8 * 3600;          // 8 часов
export const C = { access: 'cn_at', session: 'cn_rt', admin: 'cn_admin' };

const enc = new TextEncoder(), dec = new TextDecoder();
const now = () => Math.floor(Date.now() / 1000);

/** Переменные окружения: Cloudflare (env из контекста запроса) или process.env (локально). */
export function setEnv(env) { globalThis.__CN_ENV__ = env || {}; }
export function getEnv(k) {
  const e = globalThis.__CN_ENV__;
  if (e && typeof e[k] === 'string') return e[k];
  try { return globalThis.process?.env?.[k]; } catch { return undefined; }
}
export function secret() {
  const s = getEnv('SESSION_SECRET');
  return s && s.length >= 32 ? s : null;
}

async function sign(kind, payload, key) {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  return `${body}.${await hmac(key, kind + '.' + body)}`;
}
async function unsign(kind, token, key) {
  if (!key || typeof token !== 'string') return null;
  const i = token.indexOf('.');
  if (i < 10 || token.length > 2000) return null;
  const body = token.slice(0, i), sig = token.slice(i + 1);
  if (!safeEqual(await hmac(key, kind + '.' + body), sig)) return null;
  try { const p = JSON.parse(dec.decode(fromB64url(body))); return p.exp > now() ? p : null; } catch { return null; }
}

/** Токен доступа: u — id пользователя, until — окончание доступа (сек) или 0 = бессрочно. */
export const signAccess = (user) => sign('at', { u: user.id, v: user.sv || 0, until: user.accessUntil ? Math.floor(user.accessUntil / 1000) : 0, exp: now() + ACCESS_TTL }, secret());
export async function verifyAccess(token) {
  const p = await unsign('at', token, secret());
  if (!p) return null;
  if (p.until && p.until <= now()) return null;
  return p;
}

function adminKey() { const s = secret(), a = getEnv('ADMIN_PASSWORD'); return s && a ? `${s}|admin|${a}` : null; }
export const signAdmin = () => sign('adm', { a: 1, exp: now() + ADMIN_TTL }, adminKey());
export const verifyAdmin = (t) => unsign('adm', t, adminKey());

export function readCookie(header, name) {
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}
export function cookie(name, value, maxAge, { secure = true, sameSite = 'Lax', path = '/' } = {}) {
  return `${name}=${value}; Path=${path}; HttpOnly; SameSite=${sameSite}; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}
export function safeNext(next) {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  if (/^\/(login|api|admin|account)\b/.test(next)) return '/';
  return next.slice(0, 500);
}

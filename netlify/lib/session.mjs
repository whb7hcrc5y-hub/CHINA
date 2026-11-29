// Общая логика сессий для Netlify Function (Node) и Edge Function (Deno).
// Используется только Web Crypto API — работает в обеих средах.
//
// Два режима:
//
// 1) ВСТРОЕННЫЙ ПАРОЛЬ (по умолчанию, ничего настраивать не нужно).
//    В коде хранится только необратимый отпечаток пароля:
//      K = PBKDF2-SHA256(пароль, BUILTIN.salt, BUILTIN.iterations)   — 32 байта
//      BUILTIN.hash = SHA-256(K)
//    Сам пароль и K в коде отсутствуют. При верном пароле cookie = "k1.<K>",
//    edge-функция проверяет SHA-256(K) === BUILTIN.hash. Без знания пароля
//    получить K невозможно, поэтому подделать вход, даже прочитав код, нельзя.
//    Сменить встроенный пароль: node scripts/set-password.mjs "НовыйПароль"
//
// 2) ПАРОЛЬ ИЗ ПЕРЕМЕННЫХ NETLIFY (если задана COURSE_PASSWORD — она важнее встроенного).
//    cookie = "<expiresUnix>.<HMAC-SHA256(SESSION_SECRET|COURSE_PASSWORD, 'v1.<exp>')>"
//    Смена пароля автоматически завершает все старые сессии.

export const COOKIE_NAME = 'cn_session';
export const SESSION_DAYS = 30;

const enc = new TextEncoder();

// Отпечаток встроенного пароля (создан scripts/set-password.mjs). Пароля здесь нет.
export const BUILTIN = {
  salt: 'cn-logistics-course|v1',
  iterations: 210000,
  hash: '60f5de076eee5976784609eddb3aee258177d4e4e97751a9f6a1863f89fd44e3',
};

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
function fromB64url(s) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
export async function deriveBuiltinKey(input) {
  const base = await crypto.subtle.importKey('raw', enc.encode(input), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(BUILTIN.salt), iterations: BUILTIN.iterations }, base, 256));
}
const sha256hex = async (bytes) => hex(await crypto.subtle.digest('SHA-256', bytes));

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

/** Проверка пароля. Возвращает true/false. */
export async function checkPassword(input, env) {
  return (await loginToken(input, env)) !== null;
}

/** Вход: при верном пароле возвращает значение cookie, иначе null. */
export async function loginToken(input, env, nowSec) {
  if (typeof input !== 'string' || !input || input.length > 200) return null;
  if (env.COURSE_PASSWORD) return (await checkEnvPassword(input, env)) ? createToken(env, nowSec) : null;
  const k = await deriveBuiltinKey(input);
  return safeEqual(await sha256hex(k), BUILTIN.hash) ? 'k1.' + b64url(k) : null;
}

async function checkEnvPassword(input, env) {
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
  if (typeof token !== 'string') return false;
  if (!env.COURSE_PASSWORD) {
    const m = /^k1\.([A-Za-z0-9_-]{43})$/.exec(token);
    if (!m) return false;
    try { return safeEqual(await sha256hex(fromB64url(m[1])), BUILTIN.hash); } catch { return false; }
  }
  const key = signingKey(env);
  if (!key) return false;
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

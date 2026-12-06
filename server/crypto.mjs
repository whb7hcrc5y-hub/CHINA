// Криптографические примитивы на Web Crypto API (работают в Node и в Deno/Edge).
const enc = new TextEncoder();

export function b64url(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function fromB64url(s) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
export const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', k, enc.encode(data)));
}
export async function sha256hex(data) {
  return hex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? enc.encode(data) : data));
}
export function randomBytes(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return a; }
export const randomToken = (n = 32) => b64url(randomBytes(n));

/** Сравнение строк за постоянное время. */
export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// 100 000 — максимум, который допускает Cloudflare Workers (Web Crypto PBKDF2)
export const PBKDF2_ITER = 100000;
export async function hashPassword(password, salt = b64url(randomBytes(16)), iterations = PBKDF2_ITER) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations }, base, 256);
  return { hash: b64url(bits), salt, iterations };
}
export async function verifyPassword(password, rec) {
  if (!rec?.hash || typeof password !== 'string') return false;
  const { hash } = await hashPassword(password, rec.salt, rec.iterations);
  return safeEqual(hash, rec.hash);
}

// Коды без похожих символов (нет 0/O, 1/I/L)
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function randomCode(groups = 3, len = 4) {
  const out = [];
  for (let g = 0; g < groups; g++) {
    let s = '';
    while (s.length < len) { const v = randomBytes(1)[0]; if (v < 248) s += ALPHA[v % ALPHA.length]; } // 248 = 31·8, без перекоса
    out.push(s);
  }
  return out.join('-');
}
export const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^CN/, '').replace(/(.{4})(?=.)/g, '$1-');

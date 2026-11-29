// Самопроверка серверной авторизации без Netlify: npm run test:auth
import assert from 'node:assert/strict';
import * as S from '../netlify/lib/session.mjs';
const env = { COURSE_PASSWORD: 'Секрет-2026', SESSION_SECRET: 'x'.repeat(40) };
assert.equal(await S.checkPassword('Секрет-2026', env), true);
assert.equal(await S.checkPassword('секрет-2026', env), false);
assert.equal(await S.checkPassword('', env), false);
const t = await S.createToken(env);
assert.equal(await S.verifyToken(t, env), true);
assert.equal(await S.verifyToken(t, { ...env, COURSE_PASSWORD: 'новый' }), false, 'смена пароля завершает сессии');
assert.equal(await S.verifyToken(t, { ...env, SESSION_SECRET: 'y' }), false);
assert.equal(await S.verifyToken(t.replace(/.$/, c => c === 'A' ? 'B' : 'A'), env), false, 'подделка подписи');
const [exp, sig] = t.split('.');
assert.equal(await S.verifyToken(`${Number(exp) + 999}.${sig}`, env), false, 'подделка срока');
assert.equal(await S.verifyToken(t, env, Number(exp) + 1), false, 'истёкшая сессия');
assert.equal(S.readCookie('a=1; cn_session=abc; b=2'), 'abc');
assert.equal(S.safeNext('//evil.com'), '/');
assert.equal(S.safeNext('https://evil.com'), '/');
assert.equal(S.safeNext('/#/lesson/3'), '/#/lesson/3');
// Функция входа целиком
process.env.COURSE_PASSWORD = env.COURSE_PASSWORD; process.env.SESSION_SECRET = env.SESSION_SECRET;
const login = (await import('../netlify/functions/login.mjs')).default;
const req = (pw) => new Request('https://site.test/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: pw, next: '/' }) });
const bad = await login(req('wrong')); assert.equal(bad.status, 401); assert.equal(bad.headers.get('set-cookie'), null);
const good = await login(req(env.COURSE_PASSWORD)); assert.equal(good.status, 200);
const cookie = good.headers.get('set-cookie'); assert.match(cookie, /HttpOnly/); assert.match(cookie, /Secure/);
assert.equal(await S.verifyToken(S.readCookie(cookie.split(';')[0]), env), true);
console.log('✓ Авторизация: все проверки пройдены');
// Edge Function (закрывает все файлы сайта) — с имитацией окружения Netlify
globalThis.Netlify = { env: { get: (k) => env[k] } };
const gate = (await import('../netlify/edge-functions/auth-gate.js')).default;
const ctxNext = { next: async () => new Response('SECRET CONTENT', { status: 200 }) };
const html = await gate(new Request('https://site.test/#/', { headers: { accept: 'text/html' } }), ctxNext);
assert.equal(html.status, 302); assert.match(html.headers.get('location'), /^\/login\/\?next=/);
const js = await gate(new Request('https://site.test/content/lessons/02-cargo.js'), ctxNext);
assert.equal(js.status, 401); assert.equal(await js.text(), 'Unauthorized');
const forged = await gate(new Request('https://site.test/assets/memos/memo-01.pdf', { headers: { cookie: 'cn_session=9999999999.fakeSignatureXXXXXXXXXXXXXXXX' } }), ctxNext);
assert.equal(forged.status, 401, 'поддельная cookie не пускает');
const ok = await gate(new Request('https://site.test/content/lessons/02-cargo.js', { headers: { cookie: cookie.split(';')[0] } }), ctxNext);
assert.equal(ok.status, 200); assert.equal(await ok.text(), 'SECRET CONTENT'); assert.match(ok.headers.get('cache-control'), /no-store/);
console.log('✓ Edge-защита: без входа материалы недоступны, с верной сессией — доступны');

// Встроенный пароль (переменные Netlify не заданы). Сам пароль в тестах не хранится:
// для проверки успешного входа передайте его при запуске: CN_TEST_PASSWORD=... npm run test:auth
const none = {};
assert.equal(await S.loginToken('wrong-password', none), null);
assert.equal(await S.verifyToken('k1.' + 'A'.repeat(43), none), false, 'подделка не проходит');
assert.equal(await S.verifyToken(t, none), false);
delete process.env.COURSE_PASSWORD; delete process.env.SESSION_SECRET;
globalThis.Netlify = { env: { get: () => undefined } };
assert.equal((await login(req('wrong'))).status, 401);
assert.equal((await gate(new Request('https://site.test/content/lessons/01-wechat.js'), ctxNext)).status, 401);
const real = process.env.CN_TEST_PASSWORD;
if (real) {
  const bt = await S.loginToken(real, none);
  assert.ok(bt && bt.startsWith('k1.'), 'встроенный пароль принимается');
  assert.equal(await S.loginToken(real.toLowerCase(), none), null, 'регистр важен');
  assert.equal(await S.verifyToken(bt, env), false, 'при заданной COURSE_PASSWORD встроенный вход не действует');
  const r1 = await login(req(real)); assert.equal(r1.status, 200);
  const c1 = r1.headers.get('set-cookie').split(';')[0];
  assert.equal((await gate(new Request('https://site.test/content/lessons/01-wechat.js', { headers: { cookie: c1 } }), ctxNext)).status, 200);
  const fs = await import('node:fs');
  const src = ['netlify/lib/session.mjs', 'netlify/functions/login.mjs', 'netlify/edge-functions/auth-gate.js'].map((f) => fs.readFileSync(f, 'utf8')).join('');
  assert.ok(!src.includes(real), 'пароль не хранится в коде');
  console.log('✓ Встроенный пароль: вход работает без настройки Netlify, пароля в коде нет');
} else console.log('· Встроенный пароль: неверные пароли и подделки отклоняются (для проверки верного задайте CN_TEST_PASSWORD)');

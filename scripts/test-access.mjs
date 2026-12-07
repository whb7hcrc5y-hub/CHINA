// Автотесты системы доступа (сервер + edge-защита) на тестовой базе в памяти.
// Запуск: npm test
import assert from 'node:assert/strict';

process.env.CN_LOCAL_DB = 'memory';
process.env.SESSION_SECRET = 'test-secret-'.padEnd(48, 'x');
process.env.ADMIN_PASSWORD = 'admin-test-password-123';
const { handle } = await import('./dev.mjs');
const { getDb } = await import('../server/store.mjs');

let passed = 0;
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓', name); };

/** Мини-браузер с хранилищем cookie (учитывает Path). */
function client(ip = '10.0.0.' + Math.floor(Math.random() * 250)) {
  const jar = new Map();
  const send = async (method, path, body, extra = {}) => {
    const url = 'https://cn.test' + path;
    const cookies = [...jar.values()].filter((c) => path.startsWith(c.path)).map((c) => `${c.name}=${c.value}`).join('; ');
    const headers = { 'x-test-ip': ip, accept: extra.accept || 'application/json', ...(cookies ? { cookie: cookies } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...(extra.headers || {}) };
    const res = await handle(new Request(url, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' }));
    for (const sc of res.headers.getSetCookie()) {
      const [nv, ...attrs] = sc.split(';'); const [name, ...v] = nv.split('=');
      const p = (attrs.find((a) => a.trim().startsWith('Path=')) || 'Path=/').trim().slice(5);
      const age = attrs.find((a) => a.trim().startsWith('Max-Age='));
      if (age && age.trim() === 'Max-Age=0') jar.delete(name + p); else jar.set(name + p, { name, value: v.join('='), path: p });
    }
    let data = null; try { data = await res.clone().json(); } catch {}
    return { status: res.status, data, location: res.headers.get('location'), res };
  };
  return { jar, get: (p, o) => send('GET', p, null, o), post: (p, b, o) => send('POST', p, b, o), page: (p) => send('GET', p, null, { accept: 'text/html' }) };
}
const db = await getDb();

console.log('\n▶ Администратор');
const admin = client('10.1.1.1');
await t('без входа админ-API закрыт', async () => { assert.equal((await admin.get('/api/admin/data')).status, 401); });
await t('неверный пароль администратора отклоняется', async () => { assert.equal((await admin.post('/api/admin/login', { password: 'wrong' })).status, 401); });
await t('верный пароль — вход, cookie только для /api/admin, SameSite=Strict', async () => {
  const r = await admin.post('/api/admin/login', { password: process.env.ADMIN_PASSWORD });
  assert.equal(r.status, 200);
  const sc = r.res.headers.getSetCookie()[0];
  assert.match(sc, /Path=\/api\/admin/); assert.match(sc, /HttpOnly/); assert.match(sc, /SameSite=Strict/); assert.match(sc, /Secure/);
});
await t('подбор пароля администратора ограничен (5 попыток / 15 мин)', async () => {
  const brute = client('10.9.9.9');
  for (let i = 0; i < 5; i++) await brute.post('/api/admin/login', { password: 'x' + i });
  assert.equal((await brute.post('/api/admin/login', { password: process.env.ADMIN_PASSWORD })).status, 429);
});
let code1, code2, code3;
await t('создание кодов со сроком доступа', async () => {
  const r = await admin.post('/api/admin/codes', { count: 3, days: 30, buyer: 'Анна', contact: '@anna', note: 'оплата №1' });
  assert.equal(r.data.codes.length, 3);
  [code1, code2, code3] = r.data.codes.map((c) => c.code);
  assert.match(code1, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  const d = await admin.get('/api/admin/data');
  assert.equal(d.data.codes.filter((c) => c.state === 'new').length, 3);
});
await t('CSRF: запрос с чужого сайта отклоняется', async () => {
  assert.equal((await admin.post('/api/admin/codes', { count: 1 }, { headers: { origin: 'https://evil.example' } })).status, 403);
});

console.log('\n▶ Регистрация и активация кода');
const anna = client();
await t('без входа материалы курса недоступны', async () => {
  assert.equal((await anna.get('/content/lessons/02-cargo.js')).status, 401);
  assert.equal((await anna.get('/assets/memos/memo-01.pdf')).status, 401);
  const p = await anna.page('/'); assert.equal(p.status, 302); assert.match(p.location, /^\/api\/refresh/);
  const r = await anna.get('/api/refresh?next=/'); assert.match(r.location, /^\/login\//);
});
await t('страница входа и шрифты открыты', async () => {
  assert.equal((await anna.page('/login/')).status, 200);
  assert.equal((await anna.page('/admin/')).status, 200);
});
await t('несуществующий код отклоняется', async () => {
  const r = await anna.post('/api/register', { code: 'AAAA-BBBB-CCCC', name: 'Анна', email: 'anna@test.by', password: 'password123' });
  assert.equal(r.status, 404);
});
await t('регистрация с кодом: аккаунт создан, доступ 30 дней', async () => {
  const r = await anna.post('/api/register', { code: code1.toLowerCase().replace(/-/g, ' '), name: 'Анна', email: 'Anna@Test.by', password: 'password123' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.user.state, 'active');
  const days = (r.data.user.accessUntil - Date.now()) / 86400000;
  assert.ok(days > 29.9 && days <= 30);
});
await t('после активации материалы доступны', async () => {
  assert.equal((await anna.get('/content/lessons/02-cargo.js')).status, 200);
  assert.equal((await anna.page('/')).status, 200);
});
await t('повторная активация того же кода на другом аккаунте невозможна', async () => {
  const boris = client();
  const r = await boris.post('/api/register', { code: code1, name: 'Борис', email: 'boris@test.by', password: 'password123' });
  assert.equal(r.status, 409); assert.equal(r.data.error, 'code_used');
});
await t('одновременная активация одного кода — выигрывает только один', async () => {
  const [a, b] = await Promise.all([client().post('/api/register', { code: code2, name: 'X', email: 'x1@test.by', password: 'password123' }), client().post('/api/register', { code: code2, name: 'Y', email: 'y1@test.by', password: 'password123' })]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
});
await t('email уникален', async () => {
  const r = await client().post('/api/register', { code: code3, name: 'Анна 2', email: 'anna@test.by', password: 'password123' });
  assert.equal(r.status, 409); assert.equal(r.data.error, 'email_taken');
  const d = await admin.get('/api/admin/data');
  assert.equal(d.data.codes.find((c) => c.code === code3).state, 'new', 'код не сгорел при ошибке');
});
await t('пароль хранится только как хеш PBKDF2', async () => {
  const idx = await db.get('emails/anna@test.by'); const u = await db.get(`users/${idx.id}`);
  assert.ok(u.pw.hash && u.pw.salt && u.pw.iterations >= 100000);
  assert.ok(!JSON.stringify(u).includes('password123'));
  const sess = await db.list('sessions/');
  assert.ok(sess.length > 0 && !sess.some((k) => [...anna.jar.values()].some((c) => k.includes(c.value))), 'в базе хранятся хеши сессий, а не сами токены');
});

console.log('\n▶ Вход без кода');
const anna2 = client();
await t('неверный пароль отклоняется', async () => { assert.equal((await anna2.post('/api/login', { email: 'anna@test.by', password: 'nope-nope' })).status, 401); });
await t('вход по email и паролю — код больше не нужен', async () => {
  const r = await anna2.post('/api/login', { email: 'ANNA@test.by', password: 'password123' });
  assert.equal(r.status, 200); assert.equal((await anna2.get('/content/lessons/01-wechat.js')).status, 200);
});
await t('короткий токен обновляется через /api/me и /api/refresh', async () => {
  anna2.jar.delete('cn_at/');
  assert.equal((await anna2.get('/content/lessons/01-wechat.js')).status, 401);
  const r = await anna2.get('/api/refresh?next=/%23/lesson/3'); assert.equal(r.location, '/#/lesson/3');
  assert.equal((await anna2.get('/content/lessons/01-wechat.js')).status, 200);
  anna2.jar.delete('cn_at/'); await anna2.get('/api/me');
  assert.equal((await anna2.get('/content/lessons/01-wechat.js')).status, 200);
});
await t('поддельный токен доступа не проходит', async () => {
  const f = client(); f.jar.set('cn_at/', { name: 'cn_at', value: 'eyJ1IjoiYWRtaW4iLCJ1bnRpbCI6MCwiZXhwIjo5OTk5OTk5OTk5fQ.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', path: '/' });
  assert.equal((await f.get('/content/lessons/01-wechat.js')).status, 401);
});
await t('подбор пароля к аккаунту ограничен', async () => {
  const b = client();
  for (let i = 0; i < 8; i++) await b.post('/api/login', { email: 'victim@test.by', password: 'x' + i });
  assert.equal((await b.post('/api/login', { email: 'victim@test.by', password: 'y' })).status, 429);
});

const annaId = (await db.get('emails/anna@test.by')).id;
console.log('\n▶ Срок доступа');
await t('истечение срока: материалы закрыты, личный кабинет доступен', async () => {
  await admin.post('/api/admin/action', { action: 'set-until', userId: annaId, until: new Date(Date.now() - 1000).toISOString() });
  const me = await anna.get('/api/me'); assert.equal(me.data.user.state, 'expired');
  assert.equal((await anna.get('/content/lessons/01-wechat.js')).status, 401);
  const r = await anna.get('/api/refresh?next=/'); assert.equal(r.location, '/account/?expired=1');
  const d = await admin.get('/api/admin/data'); assert.equal(d.data.codes.find((c) => c.code === code1).state, 'expired');
});
await t('старый токен, выданный до истечения, тоже перестаёт работать', async () => {
  await admin.post('/api/admin/action', { action: 'set-until', userId: annaId, until: new Date(Date.now() + 3000).toISOString() });
  await anna.get('/api/me');
  assert.equal((await anna.get('/content/lessons/01-wechat.js')).status, 200);
  await new Promise((r) => setTimeout(r, 3200));
  assert.equal((await anna.get('/content/lessons/01-wechat.js')).status, 401);
});
await t('продление администратором', async () => {
  const r = await admin.post('/api/admin/action', { action: 'extend', userId: annaId, days: 90 });
  assert.equal(r.status, 200);
  const me = await anna.get('/api/me'); assert.equal(me.data.user.state, 'active');
  assert.ok((me.data.user.accessUntil - Date.now()) / 86400000 > 89);
});
await t('продление учеником новым кодом в личном кабинете', async () => {
  const c = (await admin.post('/api/admin/codes', { days: 30, forUserId: annaId, buyer: 'Анна' })).data.codes[0].code;
  const before = (await anna.get('/api/me')).data.user.accessUntil;
  const oc = (await admin.post('/api/admin/codes', { days: 30 })).data.codes[0].code;
  const other = client(); assert.equal((await other.post('/api/register', { code: oc, name: 'Олег', email: 'oleg@test.by', password: 'password123' })).status, 200);
  assert.equal((await other.post('/api/redeem', { code: c })).status, 403, 'код для конкретного покупателя не подходит другому');
  assert.equal((await client().post('/api/register', { code: c, name: 'Z', email: 'z@test.by', password: 'password123' })).status, 409);
  const r = await anna.post('/api/redeem', { code: c }); assert.equal(r.status, 200);
  assert.ok(Math.round((r.data.user.accessUntil - before) / 86400000) === 30);
});
await t('бессрочный доступ', async () => {
  const c = (await admin.post('/api/admin/codes', { days: 0 })).data.codes[0].code;
  const u = client(); const r = await u.post('/api/register', { code: c, name: 'Вечный', email: 'forever@test.by', password: 'password123' });
  assert.equal(r.data.user.accessUntil, 0); assert.equal(r.data.user.state, 'active');
});
await t('срок активации кода истёк — код не принимается', async () => {
  const c = (await admin.post('/api/admin/codes', { days: 30, activateDays: 1 })).data.codes[0];
  const rec = await db.get(`codes/${c.code}`); rec.activateBy = Date.now() - 1; await db.set(`codes/${c.code}`, rec);
  const r = await client().post('/api/register', { code: c.code, name: 'Поздний', email: 'late@test.by', password: 'password123' });
  assert.equal(r.status, 410);
  const d = await admin.get('/api/admin/data'); assert.equal(d.data.codes.find((x) => x.code === c.code).state, 'unused_expired');
});
await t('отозванный код не принимается', async () => {
  await admin.post('/api/admin/action', { action: 'revoke-code', code: code3 });
  const r = await client().post('/api/register', { code: code3, name: 'Q', email: 'q@test.by', password: 'password123' });
  assert.equal(r.status, 410);
});

console.log('\n▶ Блокировка и отзыв');
await t('блокировка: доступ закрыт сразу при следующей проверке, вход невозможен', async () => {
  await admin.post('/api/admin/action', { action: 'block', userId: annaId });
  assert.equal((await anna.get('/api/me')).status, 401, 'сессии сброшены');
  const r = await client().post('/api/login', { email: 'anna@test.by', password: 'password123' });
  assert.equal(r.status, 403); assert.equal(r.data.error, 'blocked');
  assert.equal((await anna2.get('/api/refresh?next=/')).location.startsWith('/login/'), true);
});
await t('разблокировка восстанавливает вход', async () => {
  await admin.post('/api/admin/action', { action: 'unblock', userId: annaId });
  const r = await anna.post('/api/login', { email: 'anna@test.by', password: 'password123' }); assert.equal(r.status, 200);
});
await t('полный отзыв доступа', async () => {
  const id = (await db.get('emails/oleg@test.by')).id;
  await admin.post('/api/admin/action', { action: 'revoke', userId: id });
  assert.equal((await client().post('/api/login', { email: 'oleg@test.by', password: 'password123' })).data.error, 'revoked');
  const d = await admin.get('/api/admin/data'); assert.ok(d.data.codes.some((c) => c.user?.id === id && c.state === 'revoked'));
});

console.log('\n▶ Восстановление доступа');
await t('восстановление по одноразовому коду администратора', async () => {
  const r = await admin.post('/api/admin/action', { action: 'recovery', userId: annaId });
  const rc = r.data.recoveryCode; assert.match(rc, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal((await client().post('/api/recover', { email: 'anna@test.by', code: 'AAAA-BBBB', password: 'newpassword1' })).status, 401);
  const ok = await client().post('/api/recover', { email: 'anna@test.by', code: rc, password: 'newpassword1' }); assert.equal(ok.status, 200);
  assert.equal((await client().post('/api/recover', { email: 'anna@test.by', code: rc, password: 'again12345' })).status, 401, 'код одноразовый');
  assert.equal((await anna.get('/api/me')).status, 401, 'старые сессии завершены');
  assert.equal((await client().post('/api/login', { email: 'anna@test.by', password: 'newpassword1' })).status, 200);
});
await t('смена пароля завершает сессии на других устройствах', async () => {
  const a = client(), b = client();
  await a.post('/api/login', { email: 'anna@test.by', password: 'newpassword1' });
  await b.post('/api/login', { email: 'anna@test.by', password: 'newpassword1' });
  assert.equal((await a.post('/api/password', { current: 'newpassword1', next: 'third-pass-9' })).status, 200);
  assert.equal((await a.get('/api/me')).status, 200);
  assert.equal((await b.get('/api/me')).status, 401);
});
await t('выход удаляет сессию', async () => {
  const a = client(); await a.post('/api/login', { email: 'anna@test.by', password: 'third-pass-9' });
  await a.post('/api/logout', {});
  assert.equal((await a.get('/api/me')).status, 401);
  assert.equal((await a.get('/content/lessons/01-wechat.js')).status, 401);
});

console.log('\n▶ Видео');
await t('ссылка на видео выдаётся только вошедшим и подписывается на сервере', async () => {
  assert.equal((await client().get('/api/video?id=11111111-2222-3333-4444-555555555555')).status, 401);
  const a = client(); await a.post('/api/login', { email: 'anna@test.by', password: 'third-pass-9' });
  const r = await a.get('/api/video?id=11111111-2222-3333-4444-555555555555'); assert.equal(r.data.error, 'video_not_configured');
  process.env.BUNNY_LIBRARY_ID = '12345'; process.env.BUNNY_TOKEN_KEY = 'k';
  const r2 = await a.get('/api/video?id=11111111-2222-3333-4444-555555555555'); assert.match(r2.data.url, /token=[a-f0-9]{64}&expires=\d+/);
});

console.log('\n▶ Пометки интерфейса (экскурсия)');
await t('флаг экскурсии сохраняется в аккаунте и виден в /api/me; без входа нельзя', async () => {
  const a = client(); await a.post('/api/login', { email: 'anna@test.by', password: 'third-pass-9' });
  assert.deepEqual((await a.get('/api/me')).data.user.flags, {});
  assert.equal((await a.post('/api/flag', { key: 'tour', value: 'done' })).status, 200);
  assert.equal((await a.get('/api/me')).data.user.flags.tour, 'done');
  assert.equal((await client().post('/api/flag', { key: 'tour', value: 'done' })).status, 401);
});
await t('неизвестную пометку сервер отклоняет', async () => {
  const a = client(); await a.post('/api/login', { email: 'anna@test.by', password: 'third-pass-9' });
  assert.equal((await a.post('/api/flag', { key: 'admin', value: '1' })).status, 400);
});

console.log('\n▶ Конфигурация');
await t('без SESSION_SECRET платформа закрыта (а не открыта)', async () => {
  const s = process.env.SESSION_SECRET; delete process.env.SESSION_SECRET;
  assert.equal((await client().post('/api/login', { email: 'anna@test.by', password: 'third-pass-9' })).status, 503);
  assert.equal((await anna.get('/content/lessons/01-wechat.js')).status, 401);
  assert.equal((await client().get('/api/refresh?next=/')).location, '/login/?reason=not_configured', 'понятная страница вместо JSON');
  process.env.SESSION_SECRET = s;
});
await t('PBKDF2 не превышает лимит Cloudflare Workers (100 000 итераций)', async () => {
  const { PBKDF2_ITER } = await import('../server/crypto.mjs');
  assert.ok(PBKDF2_ITER <= 100000);
});
console.log(`\n✓ Все проверки пройдены: ${passed}`);

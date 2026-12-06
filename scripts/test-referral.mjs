// Автотесты партнёрской программы: npm test
import assert from 'node:assert/strict';

process.env.CN_LOCAL_DB = 'memory';
process.env.SESSION_SECRET = 'ref-test-secret-'.padEnd(48, 'r');
process.env.ADMIN_PASSWORD = 'admin-ref-password';
const { handle } = await import('./dev.mjs');

let passed = 0;
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓', name); };

/** Отдельный «браузер» со своими cookie */
function browser(ip = '10.0.0.1', ua = 'Mozilla/5.0 (iPhone)') {
  const jar = new Map();
  return {
    jar,
    async req(method, path, body) {
      const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
      const res = await handle(new Request('https://cn.test' + path, { method, redirect: 'manual', headers: { accept: 'application/json', 'content-type': 'application/json', cookie, 'user-agent': ua, 'x-test-ip': ip }, body: body ? JSON.stringify(body) : undefined }));
      for (const sc of res.headers.getSetCookie()) { const [nv] = sc.split(';'); const [k, ...v] = nv.split('='); if (/Max-Age=0/.test(sc)) jar.delete(k); else jar.set(k, v.join('=')); }
      let data = null; try { data = await res.clone().json(); } catch {}
      return { status: res.status, data, location: res.headers.get('location') };
    },
  };
}
const admin = browser('10.9.9.9');
await admin.req('POST', '/api/admin/login', { password: process.env.ADMIN_PASSWORD });
const newCode = async (extra = {}) => (await admin.req('POST', '/api/admin/codes', { days: 365, ...extra })).data.codes[0].code;
const student = async (email, extra = {}, b = browser()) => { await b.req('POST', '/api/register', { code: await newCode(), name: 'Анна Петрова', email, password: 'password123', ...extra }); return b; };

console.log('\n▶ Партнёрская программа');
await admin.req('POST', '/api/admin/referrals/settings', { buyUrl: 'https://t.me/cn_kurator', price: '300', percent: '10', holdDays: '7' });
const anna = await student('anna@test.by');
const ref = (await anna.req('GET', '/api/referral')).data.ref;

await t('у ученика есть своя реферальная ссылка и код', async () => {
  const r = await anna.req('GET', '/api/referral');
  assert.equal(r.status, 200); assert.match(ref, /^[A-Z0-9]{6}$/); assert.equal(r.data.link, `https://cn.test/api/r/${ref}`);
  assert.equal(r.data.percent, 10); assert.equal(r.data.ready, true);
});
await t('без входа панель партнёра недоступна', async () => {
  assert.equal((await browser().req('GET', '/api/referral')).status, 401);
});
const friend = browser('10.0.0.50');
await t('ссылка ведёт в Telegram с готовым сообщением, где указан код пригласившего', async () => {
  const r = await friend.req('GET', `/api/r/${ref}`);
  assert.equal(r.status, 302);
  assert.ok(r.location.startsWith('https://t.me/cn_kurator?text='));
  assert.ok(decodeURIComponent(r.location).includes(`Код приглашения: ${ref}`));
  assert.equal(friend.jar.get('cn_ref'), ref);
});
await t('переход засчитывается, повторный с того же адреса — не уникальный, боты-превью не считаются', async () => {
  await friend.req('GET', `/api/r/${ref}`);
  await browser('10.0.0.77', 'TelegramBot (like TwitterBot)').req('GET', `/api/r/${ref}`);
  const v = (await anna.req('GET', '/api/referral')).data.visits;
  assert.equal(v.total, 2); assert.equal(v.uniq, 1);
});
await t('ПЕРЕХОД БЕЗ ПОКУПКИ НИЧЕГО НЕ НАЧИСЛЯЕТ', async () => {
  const r = (await anna.req('GET', '/api/referral')).data;
  assert.equal(r.buyers, 0); assert.equal(r.sales.length, 0); assert.equal(r.totals.pending + r.totals.ready + r.totals.paid, 0);
});
await t('несуществующий код в ссылке — просто переход в Telegram, без учёта', async () => {
  const r = await browser().req('GET', '/api/r/ZZZZZZ');
  assert.equal(r.status, 302); assert.equal(r.location, 'https://t.me/cn_kurator');
});
await t('друг перешёл по ссылке, купил код и создал аккаунт — партнёру начислено 10% (ожидает проверки)', async () => {
  await student('friend@test.by', {}, friend);
  const r = (await anna.req('GET', '/api/referral')).data;
  assert.equal(r.buyers, 1); assert.equal(r.sales[0].reward, 30); assert.equal(r.sales[0].state, 'pending'); assert.equal(r.totals.pending, 30);
  assert.ok(!JSON.stringify(r).includes('friend@test.by'), 'email покупателя скрыт'); assert.equal(r.sales[0].name, 'Ан••');
});
await t('код привязан к партнёру при выдаче (другой телефон, без cookie) + своя цена', async () => {
  const b = browser('10.0.0.60');
  await b.req('POST', '/api/register', { code: await newCode({ ref: ref.toLowerCase(), price: '450' }), name: 'Олег', email: 'oleg@test.by', password: 'password123' });
  const r = (await anna.req('GET', '/api/referral')).data;
  assert.equal(r.buyers, 2); assert.ok(r.sales.some((x) => x.reward === 45));
});
await t('код пригласившего, введённый при регистрации, тоже засчитывается', async () => {
  await student('ivan@test.by', { ref }, browser('10.0.0.61'));
  assert.equal((await anna.req('GET', '/api/referral')).data.buyers, 3);
});
await t('неверный код в форме не мешает регистрации — засчитывается по переходу по ссылке', async () => {
  const b = browser('10.0.0.62');
  await b.req('GET', `/api/r/${ref}`);
  const r = await b.req('POST', '/api/register', { code: await newCode(), name: 'Кто-то', email: 'x@test.by', password: 'password123', ref: 'NOPE00' });
  assert.equal(r.status, 200);
  assert.equal((await anna.req('GET', '/api/referral')).data.buyers, 4);
});
await t('пригласить самого себя нельзя: свой код в форме не засчитывается', async () => {
  const b = browser('10.0.0.64');
  await b.req('POST', '/api/register', { code: await newCode(), name: 'Сам', email: 'self@test.by', password: 'password123' });
  const own = (await b.req('GET', '/api/referral')).data.ref;
  await b.req('POST', '/api/redeem', { code: await newCode({ ref: own }) });
  assert.equal((await b.req('GET', '/api/referral')).data.buyers, 0);
});
await t('админ не может привязать код к несуществующему партнёру', async () => {
  const r = await admin.req('POST', '/api/admin/codes', { days: 30, ref: 'QQQQQQ' });
  assert.equal(r.status, 404); assert.match(r.data.message, /не найден/);
});
await t('проверка ссылки: своя — показывает покупки, чужая — запрещено', async () => {
  const ok = await anna.req('POST', '/api/referral/check', { link: `https://china.example/api/r/${ref}` });
  assert.equal(ok.status, 200); assert.equal(ok.data.buyers, 4);
  const other = (await friend.req('GET', '/api/referral')).data.ref;
  const no = await anna.req('POST', '/api/referral/check', { link: `https://cn.test/api/r/${other}` });
  assert.equal(no.status, 403); assert.equal(no.data.sales, undefined);
  assert.equal((await anna.req('POST', '/api/referral/check', { link: 'абракадабра' })).status, 400);
});
let sales;
await t('админ видит покупки, партнёров и переходы', async () => {
  const d = (await admin.req('GET', '/api/admin/referrals')).data;
  sales = d.sales;
  assert.equal(d.sales.length, 4); assert.ok(d.sales.every((x) => x.partner.email === 'anna@test.by'));
  const p = d.partners.find((x) => x.ref === ref); assert.equal(p.buyers, 4); assert.equal(p.visits, 3);
});
await t('после периода проверки — «К выплате»; админ отмечает «Выплачено» и «Отклонено»', async () => {
  await admin.req('POST', '/api/admin/referrals/settings', { holdDays: '0' });
  const b = await student('late@test.by', { ref }, browser('10.0.0.63'));
  let r = (await anna.req('GET', '/api/referral')).data;
  assert.equal(r.sales.find((x) => x.state === 'ready')?.reward, 30);
  await admin.req('POST', '/api/admin/referrals/action', { buyerId: sales[0].buyerId, action: 'paid' });
  await admin.req('POST', '/api/admin/referrals/action', { buyerId: sales[1].buyerId, action: 'reject' });
  r = (await anna.req('GET', '/api/referral')).data;
  assert.equal(r.sales.filter((x) => x.state === 'paid').length, 1); assert.equal(r.sales.filter((x) => x.state === 'rejected').length, 1);
  assert.equal(r.buyers, 4); assert.ok(r.totals.paid > 0);
  void b;
});
await t('если доступ покупателя отозван (возврат денег) — вознаграждение отклонено автоматически', async () => {
  const d = (await admin.req('GET', '/api/admin/referrals')).data;
  const pend = d.sales.find((x) => x.state === 'pending' || x.state === 'ready');
  await admin.req('POST', '/api/admin/action', { action: 'revoke', userId: pend.buyerId });
  const after = (await admin.req('GET', '/api/admin/referrals')).data.sales.find((x) => x.buyerId === pend.buyerId);
  assert.equal(after.state, 'rejected');
});
await t('ручная привязка: работает один раз, себе засчитать нельзя', async () => {
  await (browser('10.0.0.65')).req('POST', '/api/register', { code: await newCode(), name: 'Мария', email: 'm@test.by', password: 'password123' });
  const self = (await anna.req('GET', '/api/referral')).data.ref;
  assert.equal((await admin.req('POST', '/api/admin/referrals/assign', { email: 'm@test.by', ref: self, price: '300' })).status, 200);
  assert.equal((await admin.req('POST', '/api/admin/referrals/assign', { email: 'm@test.by', ref: self })).status, 409);
  assert.equal((await admin.req('POST', '/api/admin/referrals/assign', { email: 'anna@test.by', ref: self })).status, 400);
});
await t('ученик не может пользоваться админскими функциями партнёрки', async () => {
  assert.equal((await anna.req('GET', '/api/admin/referrals')).status, 401);
  assert.equal((await anna.req('POST', '/api/admin/referrals/action', { buyerId: sales[2].buyerId, action: 'paid' })).status, 401);
  assert.equal((await anna.req('POST', '/api/admin/referrals/settings', { percent: '90' })).status, 401);
});
await t('старые функции не сломаны: вход, коды, калькулятор-доступ', async () => {
  const b = browser('10.0.0.70');
  assert.equal((await b.req('POST', '/api/login', { email: 'anna@test.by', password: 'password123' })).status, 200);
  assert.equal((await b.req('GET', '/api/me')).status, 200);
});

console.log(`\n✓ Партнёрская программа: ${passed} проверок пройдено`);

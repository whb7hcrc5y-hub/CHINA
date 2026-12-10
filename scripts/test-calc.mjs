// Автотесты калькуляторов и курсов валют: npm test
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';

process.env.CN_LOCAL_DB = 'memory';
process.env.SESSION_SECRET = 'calc-test-secret-'.padEnd(48, 'q');
process.env.ADMIN_PASSWORD = 'admin-calc-password';
const { handle } = await import('./dev.mjs');
const { calculate, allocate } = await import('../server/calc.mjs');
const { getDb } = await import('../server/store.mjs');

let passed = 0;
const t = async (name, fn) => { await fn(); passed++; console.log('  ✓', name); };
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
const R = { byn: { BYN: 1, USD: 3, CNY: 0.42, RUB: 0.035 }, date: '2026-12-07', source: 'test' };
const item = (o = {}) => ({ price: 50, currency: 'USD', weight: 3, packMode: 'none', ...o });

console.log('\n▶ Математика распределения');
await t('пример из задания: 95 USD / 28 кг × 3 кг = 10,178571 USD', () => {
  const { perKg, share } = allocate(95, 28, 3);
  near(perKg, 3.392857, 1e-6); near(share, 10.178571, 1e-6);
});
await t('Китай → Москва: карго 3 USD/кг на ВЕСЬ вес + 200 RUB за партию, без такси', () => {
  const r = calculate({ route: 'msk', totalWeight: 28, items: [item()], taxi: { on: false, amount: 999 } }, R);
  const party = 3 * 28 * 3 + 200 * 0.035; // 259 BYN
  near(r.perKg.byn, party / 28); near(r.items[0].shareByn, (party / 28) * 3); near(r.items[0].priceByn, 150);
  near(r.items[0].totalByn, 150 + (party / 28) * 3); assert.equal(r.taxiIncluded, false);
});
await t('Китай → Москва → Беларусь: + 11 BYN грузчик + 5 BYN въезд (на всю партию)', () => {
  const r = calculate({ route: 'by', totalWeight: 28, items: [item()] }, R);
  near(r.perKg.byn, (252 + 7 + 11 + 5 + 1.7 * 28) / 28);
});
await t('фиксированные расходы не умножаются на число товаров', () => {
  const one = calculate({ route: 'by', totalWeight: 28, items: [item({ weight: 28 })] }, R);
  const many = calculate({ route: 'by', totalWeight: 28, items: Array.from({ length: 7 }, () => item({ weight: 4 })) }, R);
  near(one.totals.shareByn, many.totals.shareByn); near(many.totals.shareByn, 275 + 1.7 * 28);
});
await t('такси: включено — учитывается, выключено — ноль (в обоих калькуляторах)', () => {
  for (const route of ['msk', 'by']) {
    const off = calculate({ route, totalWeight: 20, items: [item()], taxi: { on: false, amount: 1000, currency: 'RUB' } }, R);
    const on = calculate({ route, totalWeight: 20, items: [item()], taxi: { on: true, amount: 1000, currency: 'RUB' } }, R);
    near(on.perKg.byn - off.perKg.byn, 35 / 20); assert.equal(on.taxiIncluded, true); assert.equal(off.taxiIncluded, false);
  }
});
await t('Москва → Беларусь: 1,70 BYN за каждый кг всей партии (15 кг = 25,50 BYN); в Москву — нет', () => {
  assert.equal(Math.round(1.7 * 15 * 100) / 100, 25.5);
  for (const w of [15, 40]) {
    const msk = calculate({ route: 'msk', totalWeight: w, items: [item()] }, R);
    const by = calculate({ route: 'by', totalWeight: w, items: [item()] }, R);
    near((by.perKg.byn - msk.perKg.byn) * w, 16 + 1.7 * w);
    near(msk.perKg.byn * w, 3 * w * 3 + 7);
  }
});
await t('закупочная стоимость не входит в расходы партии', () => {
  const cheap = calculate({ route: 'msk', totalWeight: 10, items: [item({ price: 1 })] }, R);
  const pricey = calculate({ route: 'msk', totalWeight: 10, items: [item({ price: 5000 })] }, R);
  near(cheap.perKg.byn, pricey.perKg.byn); near(cheap.items[0].shareByn, pricey.items[0].shareByn);
});
await t('несколько товаров: доли пропорциональны весу и в сумме дают расходы партии', () => {
  const r = calculate({ route: 'by', totalWeight: 10, items: [item({ weight: 2 }), item({ weight: 3, currency: 'CNY', price: 100 }), item({ weight: 5, currency: 'BYN', price: 40 })] }, R);
  near(r.items[1].shareByn / r.items[0].shareByn, 1.5); near(r.totals.shareByn, 3 * 10 * 3 + 7 + 16 + 17);
  near(r.items[1].priceByn, 42); near(r.items[2].priceByn, 40);
});
await t('упаковка: вес прибавляется один раз, если не включён в вес товара', () => {
  const sep = calculate({ route: 'msk', totalWeight: 10, items: [item({ packMode: 'weight', packWeight: 0.5, packIncluded: false })] }, R);
  const inc = calculate({ route: 'msk', totalWeight: 10, items: [item({ packMode: 'weight', packWeight: 0.5, packIncluded: true })] }, R);
  near(sep.items[0].weightUsed, 3.5); near(inc.items[0].weightUsed, 3); assert.equal(inc.items[0].packCounted, false);
});
await t('габариты: объёмный вес только справочно, в тариф не входит', () => {
  const r = calculate({ route: 'msk', totalWeight: 10, items: [item({ packMode: 'dims', dims: [50, 40, 30] })] }, R);
  near(r.items[0].volumetric, 12); near(r.items[0].weightUsed, 3);
});
await t('вес товаров больше веса партии — понятная ошибка', () => {
  assert.throws(() => calculate({ route: 'msk', totalWeight: 2, items: [item({ weight: 3 })] }, R), /больше общего веса/);
});
await t('пустые и неверные значения отклоняются', () => {
  assert.throws(() => calculate({ route: 'msk', totalWeight: 0, items: [item()] }, R));
  assert.throws(() => calculate({ route: 'msk', totalWeight: 5, items: [item({ currency: 'EUR' })] }, R));
  assert.throws(() => calculate({ route: 'x', totalWeight: 5, items: [item()] }, R));
});

console.log('\n▶ Сервер: курсы НБ РБ, доступ, скрытые тарифы');
const db = await getDb();
const nbrb = (usd = 2.95) => [
  { Cur_Abbreviation: 'USD', Cur_Scale: 1, Cur_OfficialRate: usd, Date: '2026-12-07T00:00:00' },
  { Cur_Abbreviation: 'CNY', Cur_Scale: 10, Cur_OfficialRate: 4.1, Date: '2026-12-07T00:00:00' },
  { Cur_Abbreviation: 'RUB', Cur_Scale: 100, Cur_OfficialRate: 3.6, Date: '2026-12-07T00:00:00' },
];
let fetchCalls = 0, fetchMode = 'ok';
globalThis.__CN_FETCH__ = async () => { fetchCalls++; if (fetchMode === 'fail') throw new Error('offline'); return new Response(JSON.stringify(nbrb()), { status: 200 }); };

const cookies = new Map();
const req = async (method, path, body) => {
  const cookie = [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  const res = await handle(new Request('https://cn.test' + path, { method, headers: { accept: 'application/json', 'content-type': 'application/json', cookie }, body: body ? JSON.stringify(body) : undefined }));
  for (const sc of res.headers.getSetCookie()) { const [nv] = sc.split(';'); const [k, ...v] = nv.split('='); if (/Max-Age=0/.test(sc)) cookies.delete(k); else cookies.set(k, v.join('=')); }
  let data = null; try { data = await res.json(); } catch {}
  return { status: res.status, data };
};
await req('POST', '/api/admin/login', { password: process.env.ADMIN_PASSWORD });
const code = (await req('POST', '/api/admin/codes', { days: 30 })).data.codes[0].code;
const input = { route: 'by', totalWeight: 28, items: [item()], taxi: { on: true, amount: 500, currency: 'RUB' } };

await t('без входа калькулятор недоступен', async () => {
  const anon = await handle(new Request('https://cn.test/api/calc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) }));
  assert.equal(anon.status, 401);
});
await req('POST', '/api/register', { code, name: 'Тест', email: 'calc@test.by', password: 'password123' });
await t('расчёт по официальному курсу НБ РБ (CNY за 10, RUB за 100 — пересчёт на 1 единицу)', async () => {
  const r = await req('POST', '/api/calc', input);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const party = 3 * 28 * 2.95 + 200 * 0.036 + 11 + 5 + 1.7 * 28 + 500 * 0.036;
  near(r.data.result.perKg.byn, party / 28); assert.equal(r.data.result.rates.date, '2026-12-07');
});
await t('тарифы карго в ответ не попадают', async () => {
  const r = await req('POST', '/api/calc', input);
  const text = JSON.stringify(r.data);
  for (const w of ['cargoUsdPerKg', 'perKgByn', 'fixed', 'TARIFF', 'tariff']) assert.ok(!text.includes(w), w);
});
await t('тарифы карго отсутствуют в файлах ученика (public/, кроме защищённой админ-панели)', () => {
  // Тарифы редактируются только в админ-панели (под паролем, значения приходят с сервера).
  // В файлах, которые видит ученик, не должно быть ни ставок, ни даже их названий.
  const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
  const files = walk('public').filter((f) => /\.(js|html|json)$/.test(f) && !f.includes(`${sep}admin${sep}`));
  for (const f of files) { const src = readFileSync(f, 'utf8'); for (const w of ['cargoUsdPerKg', 'perKgByn']) assert.ok(!src.includes(w), `${f} содержит ${w}`); }
});
await t('курсы кешируются (повторный расчёт без нового запроса к НБ РБ)', async () => {
  const before = fetchCalls; await req('POST', '/api/calc', input); assert.equal(fetchCalls, before);
});
await t('источник недоступен, свежего кеша нет — ошибка, а не выдуманный курс', async () => {
  await db.del('rates/nbrb'); fetchMode = 'fail';
  const r = await req('POST', '/api/calc', input);
  assert.equal(r.status, 503); assert.equal(r.data.result, undefined); assert.match(r.data.message, /недоступны/);
});
await t('источник недоступен, есть официальный курс до 4 суток — используется с пометкой', async () => {
  await db.set('rates/nbrb', { byn: { BYN: 1, USD: 2.9, CNY: 0.41, RUB: 0.036 }, date: '2026-12-05', fetchedAt: Date.now() - 2 * 86400000, source: 'НБ РБ' });
  const r = await req('POST', '/api/calc', input);
  assert.equal(r.status, 200); assert.equal(r.data.result.rates.stale, true); assert.equal(r.data.result.rates.date, '2026-12-05');
});
await t('устаревший кеш (старше 4 суток) не используется', async () => {
  await db.set('rates/nbrb', { byn: { BYN: 1, USD: 2.9, CNY: 0.41, RUB: 0.036 }, date: '2026-11-01', fetchedAt: Date.now() - 6 * 86400000, source: 'НБ РБ' });
  assert.equal((await req('POST', '/api/calc', input)).status, 503);
  fetchMode = 'ok';
});

console.log('\n▶ Обновления сайта');
await t('админ публикует обновление — ученик его видит', async () => {
  cookies.clear();
  await req('POST', '/api/admin/login', { password: process.env.ADMIN_PASSWORD });
  assert.equal((await req('POST', '/api/admin/updates', { version: '9.9', date: '2026-12-08', title: 'Тест', items: 'Пункт 1\nПункт 2' })).status, 200);
  await req('POST', '/api/login', { email: 'calc@test.by', password: 'password123' });
  const r = await req('GET', '/api/updates');
  assert.ok(r.data.releases.some((x) => x.version === '9.9' && x.items.length === 2));
});
await t('ученик не может публиковать обновления', async () => {
  cookies.delete('cn_admin');
  assert.equal((await req('POST', '/api/admin/updates', { version: '1.0', items: 'x' })).status, 401);
});

console.log('\n▶ Редактируемые тарифы и быстрый калькулятор');
await t('GET /api/rates отдаёт курсы для быстрого калькулятора «Стоимость товара»', async () => {
  await req('POST', '/api/login', { email: 'calc@test.by', password: 'password123' });
  const r = await req('GET', '/api/rates');
  assert.equal(r.status, 200);
  assert.ok(r.data.byn && r.data.byn.USD > 0 && r.data.byn.CNY > 0 && r.data.byn.RUB > 0, JSON.stringify(r.data));
});
await t('ответ расчёта разбивает доставку на участки Китай→Москва и Москва→Беларусь', async () => {
  const r = await req('POST', '/api/calc', input);
  const L = r.data.result.legs;
  assert.ok(L && L.chinaMoscow > 0 && L.moscowBelarus > 0 && L.extras > 0, JSON.stringify(L));
  near(L.chinaMoscow + L.moscowBelarus + L.extras, L.total, 0.02);
  near(L.moscowBelarus, 1.7 * 28 + 16, 0.02); // 1,70/кг × 28 + фикс. BYN-сборы Беларуси
});
await t('админ меняет тариф Москва→Беларусь — расчёт сразу учитывает новое значение', async () => {
  cookies.clear();
  await req('POST', '/api/admin/login', { password: process.env.ADMIN_PASSWORD });
  const save = await req('POST', '/api/admin/tariffs', { by: { cargoUsdPerKg: 3, perKgByn: 2, fixed: [{ amount: 200, cur: 'RUB', leg: 'cn' }] }, msk: { cargoUsdPerKg: 3, fixed: [] } });
  assert.equal(save.status, 200); assert.equal(save.data.tariffs.by.perKgByn, 2);
  await req('POST', '/api/login', { email: 'calc@test.by', password: 'password123' });
  const r = await req('POST', '/api/calc', input);
  near(r.data.result.legs.moscowBelarus, 2 * 28, 0.02); // новая ставка 2 BYN/кг, BYN-сборы убраны
  near(r.data.result.legs.moscowBelarusPerKg, 2, 1e-6);
});
await t('ученик не может менять тарифы', async () => {
  cookies.delete('cn_admin');
  assert.equal((await req('POST', '/api/admin/tariffs', { by: {} })).status, 401);
});

console.log(`\n✓ Калькуляторы и курсы: ${passed} проверок пройдено`);

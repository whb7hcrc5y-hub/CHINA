// Партнёрская (реферальная) программа. Выполняется ТОЛЬКО на сервере.
//
// Главный принцип: вознаграждение начисляется НЕ за переход по ссылке, а только когда
// приглашённый человек АКТИВИРОВАЛ оплаченный код доступа (код выдаётся только после оплаты).
// Переходы по ссылке лишь показываются партнёру как статистика.
//
// Структура базы:
//   settings/referral       — настройки: ссылка для покупки (Telegram), цена курса, процент, период ожидания
//   refs/<КОД>              — реферальный код партнёра → { userId }
//   refvisits/<КОД>         — счётчик переходов { total, uniq, last }
//   refseen/<КОД>/<ip>/<д>  — отметка уникального перехода (1 раз в сутки с одного адреса)
//   coderef/<КОД ДОСТУПА>   — к какому партнёру администратор привязал код при выдаче, и цена
//   refsales/<id ученика>   — приглашённый покупатель: партнёр, сумма, вознаграждение, статус
import { getDb } from './store.mjs';
import { randomCode, sha256hex } from './crypto.mjs';
import { ApiError, userState } from './access.mjs';

const DAY = 86400000;
const fail = (s, c, m) => { throw new ApiError(s, c, m); };
const now = () => Date.now();
export const DEFAULTS = { buyUrl: 'https://t.me/BelChhina', price: 44.7, percent: 10, holdDays: 7, currency: 'BYN' };
export const normRef = (r) => String(r || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
const money = (n) => Math.round(n * 100) / 100;

export async function getSettings() {
  const db = await getDb();
  return { ...DEFAULTS, ...((await db.get('settings/referral')) || {}) };
}
export async function saveSettings(b) {
  const s = await getSettings();
  const url = String(b.buyUrl ?? s.buyUrl).trim();
  if (url && !/^https:\/\/[^\s<>"']+$/.test(url)) fail(400, 'bad_url', 'Ссылка для покупки должна начинаться с https:// (например, https://t.me/ваш_ник).');
  const price = Number(String(b.price ?? s.price).replace(',', '.'));
  const percent = Number(String(b.percent ?? s.percent).replace(',', '.'));
  const holdDays = parseInt(b.holdDays ?? s.holdDays, 10);
  if (!(price >= 0 && price <= 100000)) fail(400, 'bad_price', 'Укажите цену курса.');
  if (!(percent >= 0 && percent <= 100)) fail(400, 'bad_percent', 'Процент — от 0 до 100.');
  if (!(holdDays >= 0 && holdDays <= 90)) fail(400, 'bad_hold', 'Период ожидания — от 0 до 90 дней.');
  const next = { buyUrl: url.slice(0, 300), price: money(price), percent, holdDays, currency: 'BYN' };
  await (await getDb()).set('settings/referral', next);
  return next;
}

/** Ссылка, куда ведёт реферальная ссылка. Для t.me/<ник> — с готовым сообщением, где указан код партнёра. */
export function buyLink(buyUrl, ref) {
  if (!buyUrl) return '';
  const m = buyUrl.match(/^https:\/\/(?:t\.me|telegram\.me)\/([A-Za-z0-9_]{4,64})\/?$/);
  if (m && ref) return `https://t.me/${m[1]}?text=${encodeURIComponent(`Здравствуйте! Хочу купить курс CN Logistics. Код приглашения: ${ref}`)}`;
  return buyUrl;
}

/** Реферальный код ученика (создаётся при первом обращении). */
export async function ensureRef(u) {
  const db = await getDb();
  if (u.ref) return u.ref;
  for (let i = 0; i < 8; i++) {
    const ref = randomCode(1, 6);
    if (await db.set(`refs/${ref}`, { userId: u.id, createdAt: now() }, { onlyIfNew: true })) {
      const fresh = await db.get(`users/${u.id}`);
      if (fresh.ref) { await db.del(`refs/${ref}`); return fresh.ref; } // параллельный запрос успел раньше
      fresh.ref = ref; await db.set(`users/${u.id}`, fresh);
      u.ref = ref; return ref;
    }
  }
  fail(500, 'server', 'Не удалось создать реферальный код. Попробуйте ещё раз.');
}
async function refOwner(ref) {
  ref = normRef(ref); if (!ref) return null;
  const db = await getDb();
  const r = await db.get(`refs/${ref}`);
  return r ? { ref, userId: r.userId } : null;
}

/** Переход по реферальной ссылке: учитываем визит и ведём в Telegram. */
export async function visit(rawRef, { ip = '', ua = '' } = {}) {
  const s = await getSettings();
  const owner = await refOwner(rawRef);
  if (owner && !/bot|crawl|spider|preview|facebookexternalhit|whatsapp|vkshare|skype/i.test(ua)) {
    const db = await getDb();
    const day = new Date().toISOString().slice(0, 10);
    const uniq = await db.set(`refseen/${owner.ref}/${(await sha256hex('rv|' + ip)).slice(0, 20)}/${day}`, 1, { onlyIfNew: true });
    for (let i = 0; i < 5; i++) { // атомарное увеличение счётчика
      const cur = await db.getMeta(`refvisits/${owner.ref}`);
      const v = cur?.data || { total: 0, uniq: 0 };
      const next = { total: v.total + 1, uniq: v.uniq + (uniq ? 1 : 0), last: now() };
      if (await db.set(`refvisits/${owner.ref}`, next, cur ? { onlyIfMatch: cur.etag } : { onlyIfNew: true })) break;
    }
  }
  return { owner, to: buyLink(s.buyUrl, owner?.ref) };
}

/** Привязка кода доступа к партнёру при выдаче (из админ-панели). */
export async function bindCodes(codes, rawRef, rawPrice) {
  const ref = normRef(rawRef);
  const price = rawPrice === '' || rawPrice == null ? null : Number(String(rawPrice).replace(',', '.'));
  if (price != null && !(price >= 0 && price <= 100000)) fail(400, 'bad_price', 'Неверная цена.');
  if (!ref && price == null) return;
  if (ref && !(await refOwner(ref))) fail(404, 'no_ref', `Реферальный код ${ref} не найден. Проверьте его у ученика в личном кабинете.`);
  const db = await getDb();
  for (const c of codes) await db.set(`coderef/${c.code}`, { ref, price });
}
export async function checkRef(rawRef) {
  const ref = normRef(rawRef);
  if (ref && !(await refOwner(ref))) fail(404, 'no_ref', `Реферальный код ${ref} не найден. Проверьте его у ученика в личном кабинете.`);
}

/** Засчитываем покупку: вызывается после успешной регистрации по оплаченному коду. Ошибки здесь не ломают регистрацию. */
export async function attribute(user, { formRef = '', cookieRef = '' } = {}) {
  const db = await getDb();
  const code = user.codes?.[0];
  const bound = code ? await db.get(`coderef/${code}`) : null;
  let source = '', owner = null;
  for (const [src, r] of [['code', bound?.ref], ['form', formRef], ['link', cookieRef]]) {
    const o = await refOwner(r);
    if (o && o.userId !== user.id) { owner = o; source = src; break; }
  }
  if (!owner) return null;
  return createSale(user, owner, source, bound?.price, code);
}
async function createSale(user, owner, source, boundPrice, code = '') {
  const db = await getDb();
  const s = await getSettings();
  const price = boundPrice != null ? boundPrice : s.price;
  const sale = { buyerId: user.id, buyerName: user.name, ref: owner.ref, refUserId: owner.userId, code, source, price: money(price), percent: s.percent, reward: money(price * s.percent / 100), status: 'pending', createdAt: now(), holdUntil: now() + s.holdDays * DAY, paidAt: 0 };
  if (!(await db.set(`refsales/${user.id}`, sale, { onlyIfNew: true }))) return null; // каждый покупатель засчитывается один раз
  return sale;
}

/** Статус для показа: ожидает | к выплате | выплачено | отклонено */
async function saleState(s, buyer) {
  if (s.status === 'paid') return 'paid';
  if (s.status === 'rejected') return 'rejected';
  if (buyer && userState(buyer) === 'revoked') return 'rejected';
  return now() < s.holdUntil ? 'pending' : 'ready';
}
const maskName = (n) => { const w = String(n || 'Покупатель').trim().split(/\s+/)[0]; return w.length <= 2 ? w + '…' : w.slice(0, 2) + '•'.repeat(Math.min(5, w.length - 2)); };

async function allSales() {
  const db = await getDb();
  return (await Promise.all((await db.list('refsales/')).map((k) => db.get(k)))).filter(Boolean);
}

/** Панель партнёра в личном кабинете ученика. */
export async function partnerData(u, origin) {
  const db = await getDb();
  const ref = await ensureRef(u);
  const s = await getSettings();
  const visits = (await db.get(`refvisits/${ref}`)) || { total: 0, uniq: 0 };
  const mine = (await allSales()).filter((x) => x.refUserId === u.id).sort((a, b) => b.createdAt - a.createdAt);
  const sales = [];
  const totals = { pending: 0, ready: 0, paid: 0 };
  for (const x of mine) {
    const st = await saleState(x, await db.get(`users/${x.buyerId}`));
    if (totals[st] != null) totals[st] = money(totals[st] + x.reward);
    sales.push({ name: maskName(x.buyerName), date: x.createdAt, reward: x.reward, state: st, holdUntil: x.holdUntil, paidAt: x.paidAt });
  }
  return { ref, link: `${origin}/api/r/${ref}`, percent: s.percent, currency: s.currency, ready: !!s.buyUrl, visits: { total: visits.total, uniq: visits.uniq }, buyers: sales.filter((x) => x.state !== 'rejected').length, sales, totals };
}
/** Проверка ссылки, которую ученик вставил в своей панели: показываем данные только по СВОЕЙ ссылке. */
export function refFromLink(link) {
  const m = String(link || '').match(/\/r\/([A-Za-z0-9]{4,12})/) || String(link || '').trim().match(/^([A-Za-z0-9]{4,12})$/);
  return m ? normRef(m[1]) : '';
}

/* ───── Администратор ───── */
export async function adminReferrals() {
  const db = await getDb();
  const settings = await getSettings();
  const sales = await allSales();
  const users = {};
  const getU = async (id) => (users[id] ??= await db.get(`users/${id}`));
  const out = [];
  for (const x of sales.sort((a, b) => b.createdAt - a.createdAt)) {
    const buyer = await getU(x.buyerId), partner = await getU(x.refUserId);
    out.push({ ...x, state: await saleState(x, buyer), buyer: buyer ? { name: buyer.name, email: buyer.email } : null, partner: partner ? { name: partner.name, email: partner.email } : null });
  }
  const partners = [];
  for (const k of await db.list('refs/')) {
    const ref = k.slice(5); const r = await db.get(k); const u = await getU(r.userId);
    const v = (await db.get(`refvisits/${ref}`)) || { total: 0, uniq: 0 };
    const own = out.filter((x) => x.refUserId === r.userId && x.state !== 'rejected');
    partners.push({ ref, name: u?.name || '—', email: u?.email || '', visits: v.total, uniq: v.uniq, buyers: own.length, earned: money(own.reduce((s, x) => s + x.reward, 0)), paid: money(own.filter((x) => x.state === 'paid').reduce((s, x) => s + x.reward, 0)) });
  }
  return { settings, sales: out, partners: partners.sort((a, b) => b.buyers - a.buyers || b.visits - a.visits) };
}
export async function adminSaleAction({ buyerId, action }) {
  const db = await getDb();
  const r = await db.getMeta(`refsales/${buyerId}`);
  if (!r) fail(404, 'no_sale', 'Запись не найдена.');
  const s = r.data;
  if (action === 'paid') { s.status = 'paid'; s.paidAt = now(); }
  else if (action === 'reject') s.status = 'rejected';
  else if (action === 'restore') { s.status = 'pending'; s.paidAt = 0; }
  else if (action === 'delete') { await db.del(`refsales/${buyerId}`); return { ok: true }; }
  else fail(400, 'bad_action', 'Неизвестное действие.');
  if (!(await db.set(`refsales/${buyerId}`, s, { onlyIfMatch: r.etag }))) fail(409, 'conflict', 'Запись только что изменилась. Обновите список.');
  return { ok: true };
}
/** Ручная привязка: клиент пришёл без ссылки, но сказал, от кого он. */
export async function adminAssign({ email, ref, price }) {
  const db = await getDb();
  const idx = await db.get(`emails/${String(email || '').trim().toLowerCase()}`);
  const user = idx ? await db.get(`users/${idx.id}`) : null;
  if (!user) fail(404, 'no_user', 'Ученик с таким email не найден.');
  const owner = await refOwner(ref);
  if (!owner) fail(404, 'no_ref', 'Реферальный код не найден.');
  if (owner.userId === user.id) fail(400, 'self', 'Нельзя засчитать ученика самому себе.');
  const p = price === '' || price == null ? null : Number(String(price).replace(',', '.'));
  if (p != null && !(p >= 0 && p <= 100000)) fail(400, 'bad_price', 'Неверная цена.');
  const sale = await createSale(user, owner, 'manual', p, user.codes?.[0] || '');
  if (!sale) fail(409, 'exists', 'Этот ученик уже засчитан партнёру.');
  return { ok: true };
}

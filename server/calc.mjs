// Калькуляторы себестоимости. Тарифы хранятся ТОЛЬКО на сервере и в интерфейс ученика
// в виде отдельных «секретных» ставок не попадают. Их можно менять в админ‑панели
// (settings/tariffs в базе), а не править код. Значения по умолчанию — ниже.
//
// Логика полного расчёта (калькулятор «Полная стоимость груза»):
//   расходы партии = карго Китай→Москва (USD/кг × общий вес) + доставка Москва→Беларусь
//                    (BYN/кг × общий вес, только маршрут by) + фиксированные сборы + такси
//   логистика за 1 кг = расходы партии / общий вес партии
//   доля товара = логистика за 1 кг × расчётный вес товара   (пропорционально весу)
//   себестоимость = закупочная стоимость товара + доля товара
// Закупочная стоимость в расходы партии НЕ входит. Расчётная валюта — BYN.
// Тарификация по фактическому весу; объёмный вес — только справочно.
import { getDb } from './store.mjs';

// Значения по умолчанию. fixed[].leg: 'cn' — участок Китай→Москва, 'by' — Москва→Беларусь.
export const TARIFFS = {
  msk: { cargoUsdPerKg: 3, perKgByn: 0, fixed: [{ amount: 200, cur: 'RUB', leg: 'cn' }] },
  by: { cargoUsdPerKg: 3, perKgByn: 1.7, fixed: [{ amount: 200, cur: 'RUB', leg: 'cn' }, { amount: 11, cur: 'BYN', leg: 'by' }, { amount: 5, cur: 'BYN', leg: 'by' }] },
};
const CURS = ['BYN', 'USD', 'CNY', 'RUB'];
export const VOL_DIVISOR = 5000;

export class CalcError extends Error {}
const bad = (m) => { throw new CalcError(m); };
const num = (v, name, { min = 0, max = 1e7, gt = false } = {}) => {
  const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : v;
  if (!Number.isFinite(n)) bad(`Укажите ${name}.`);
  if (gt ? n <= min : n < min) bad(`Значение «${name}» должно быть ${gt ? 'больше' : 'не меньше'} ${min}.`);
  if (n > max) bad(`Значение «${name}» слишком большое.`);
  return n;
};

/* ───── Редактируемые тарифы (админ‑панель). Форма базы совпадает с TARIFFS. ───── */
const TARIFF_KEY = 'settings/tariffs';
const cleanLeg = (l) => (l === 'by' ? 'by' : 'cn');
const cleanCur = (c) => (CURS.includes(c) ? c : 'BYN');
const posNum = (v, max = 1e6) => { if (v === '' || v == null) return null; const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) && n >= 0 && n <= max ? n : null; };

function normalizeTariffs(raw) {
  const out = {};
  for (const route of ['msk', 'by']) {
    const d = TARIFFS[route];
    const r = (raw && raw[route]) || {};
    const cargo = posNum(r.cargoUsdPerKg, 1e4);
    const perKg = posNum(r.perKgByn, 1e4);
    let fixed = Array.isArray(r.fixed)
      ? r.fixed.map((f) => ({ amount: posNum(f.amount), cur: cleanCur(f.cur), leg: cleanLeg(f.leg) })).filter((f) => f.amount != null).slice(0, 12)
      : null;
    out[route] = {
      cargoUsdPerKg: cargo != null ? cargo : d.cargoUsdPerKg,
      perKgByn: route === 'by' ? (perKg != null ? perKg : d.perKgByn) : 0,
      fixed: fixed || d.fixed.map((f) => ({ ...f })),
    };
  }
  return out;
}

/** Текущие тарифы: значения из базы поверх значений по умолчанию. */
export async function getTariffs() {
  try {
    const db = await getDb();
    const saved = await db.get(TARIFF_KEY);
    return normalizeTariffs(saved);
  } catch { return normalizeTariffs(null); }
}
/** Сохранение тарифов из админ‑панели. */
export async function saveTariffs(body) {
  const next = normalizeTariffs(body);
  const db = await getDb();
  await db.set(TARIFF_KEY, next);
  return next;
}

/** Чистое распределение общих расходов по весу (используется и в тестах). */
export function allocate(partyCost, totalWeight, itemWeight) {
  const perKg = partyCost / totalWeight;
  return { perKg, share: perKg * itemWeight };
}

export function calculate(input, rates, tariffs) {
  const route = input?.route === 'by' ? 'by' : input?.route === 'msk' ? 'msk' : bad('Неизвестный калькулятор.');
  const T = (tariffs && tariffs[route]) || TARIFFS[route];
  const R = rates.byn;
  const toByn = (amount, cur) => { if (!CURS.includes(cur) || !(R[cur] > 0)) bad('Неизвестная валюта.'); return amount * R[cur]; };

  const totalWeight = num(input.totalWeight, 'общий вес партии, кг', { min: 0, gt: true, max: 20000 });
  const items = Array.isArray(input.items) ? input.items : [];
  if (!items.length) bad('Добавьте хотя бы один товар.');
  if (items.length > 30) bad('Не больше 30 товаров в одном расчёте.');

  const taxiOn = !!input.taxi?.on;
  const taxiAmount = taxiOn ? num(input.taxi.amount, 'стоимость такси', { max: 1e6 }) : 0;
  const taxiCur = taxiOn ? String(input.taxi.currency || 'RUB') : 'RUB';
  const taxiByn = taxiOn ? toByn(taxiAmount, taxiCur) : 0;

  // Участки логистики (без стоимости товаров!). cn — Китай→Москва, by — Москва→Беларусь.
  const fixedByn = (leg) => (T.fixed || []).filter((f) => (f.leg || 'cn') === leg).reduce((s, f) => s + toByn(f.amount, f.cur), 0);
  const legCnByn = T.cargoUsdPerKg * totalWeight * R.USD + fixedByn('cn');
  const legByByn = (T.perKgByn || 0) * totalWeight + fixedByn('by');
  const partyByn = legCnByn + legByByn + taxiByn;
  const perKgByn = partyByn / totalWeight;

  let sumWeight = 0;
  const out = items.map((it, i) => {
    const label = `товар ${i + 1}`;
    const priceCur = CURS.slice(0, 3).includes(it.currency) ? it.currency : bad('Валюта товара: BYN, USD или CNY.');
    const price = num(it.price, `стоимость (${label})`, { max: 1e7 });
    const weight = num(it.weight, `вес (${label}), кг`, { min: 0, gt: true, max: 20000 });
    const mode = ['none', 'weight', 'dims'].includes(it.packMode) ? it.packMode : 'none';
    let packW = 0, packCounted = false, volumetric = null;
    if (mode === 'weight') {
      packW = num(it.packWeight ?? 0, `вес упаковки (${label}), кг`, { max: 10000 });
      packCounted = !it.packIncluded && packW > 0; // упаковка не учитывается дважды
    }
    if (mode === 'dims') {
      const d = (it.dims || []).map((x, k) => num(x, `габарит ${k + 1} (${label}), см`, { min: 0, gt: true, max: 1000 }));
      if (d.length !== 3) bad(`Укажите длину, ширину и высоту (${label}).`);
      volumetric = (d[0] * d[1] * d[2]) / VOL_DIVISOR; // справочно, в тариф не входит
    }
    const weightUsed = weight + (packCounted ? packW : 0);
    sumWeight += weightUsed;
    const priceByn = toByn(price, priceCur);
    const shareByn = perKgByn * weightUsed;
    return { name: String(it.name || '').slice(0, 80), price, currency: priceCur, priceByn, weight, packWeight: packW, packCounted, packIncluded: mode === 'weight' && !!it.packIncluded, volumetric, weightUsed, shareByn, totalByn: priceByn + shareByn };
  });
  if (sumWeight > totalWeight * (1 + 1e-9)) bad(`Суммарный вес товаров (${round(sumWeight, 3)} кг) больше общего веса партии (${round(totalWeight, 3)} кг). Проверьте вес партии и товаров.`);

  const usd = (b) => b / R.USD;
  return {
    route, totalWeight, sumWeight, taxiIncluded: taxiOn && taxiAmount > 0,
    perKg: { byn: perKgByn, usd: usd(perKgByn) },
    legs: { // участки общей логистики всей партии, BYN
      chinaMoscow: round(legCnByn), moscowBelarus: round(legByByn), extras: round(taxiByn),
      total: round(partyByn),
      moscowBelarusPerKg: round(T.perKgByn || 0, 4), // для маршрута by — ставка за 1 кг (видна ученику по его же запросу)
    },
    items: out.map((o) => ({ ...o, shareUsd: usd(o.shareByn), totalUsd: usd(o.totalByn), priceUsd: usd(o.priceByn) })),
    totals: { priceByn: out.reduce((s, o) => s + o.priceByn, 0), shareByn: out.reduce((s, o) => s + o.shareByn, 0), totalByn: out.reduce((s, o) => s + o.totalByn, 0) },
    rates: { date: rates.date, source: rates.source, stale: !!rates.stale, usdByn: R.USD },
    volDivisor: VOL_DIVISOR,
  };
}
export const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

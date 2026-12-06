// Раздел «Калькуляторы»: два отдельных калькулятора себестоимости.
//   #/calc/msk — Китай → Москва
//   #/calc/by  — Китай → Москва → Беларусь
// Тарифы перевозки и сам расчёт находятся на сервере (/api/calc) — в браузере их нет.
// Курсы валют — официальные курсы НБ РБ, их подставляет сервер.
import { icon, esc } from './format.js';

const ROUTES = {
  msk: { title: 'Китай → Москва', sub: 'Себестоимость товара до Москвы', glyph: '运' },
  by: { title: 'Китай → Москва → Беларусь', sub: 'Себестоимость с доставкой до Беларуси', glyph: '路' },
};
const DISCLAIMER = 'Расчёт является ориентировочным. Фактическая стоимость может отличаться примерно на 5 BYN и более в зависимости от тарифов перевозчиков, веса и дополнительных расходов. У разных карго и клиентов условия могут отличаться.';
const VOL_DIVISOR = 5000; // только для справочного объёмного веса

const blankItem = () => ({ name: '', price: '', currency: 'USD', weight: '', packMode: 'none', packWeight: '', packIncluded: false, dims: ['', '', ''] });
const state = {
  msk: { totalWeight: '', items: [blankItem()], taxi: { on: false, amount: '', currency: 'RUB' }, result: null },
  by: { totalWeight: '', items: [blankItem()], taxi: { on: false, amount: '', currency: 'RUB' }, result: null },
};

const n = (v) => parseFloat(String(v ?? '').replace(',', '.'));
const money = (v) => (Number.isFinite(v) ? v.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—');
const kg = (v) => (Number.isFinite(v) ? v.toLocaleString('ru-RU', { maximumFractionDigits: 3 }) : '—');
const fmtDate = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split('-').reverse().join('.') : d);
const sel = (name, val, opts, attrs = '') => `<select name="${name}" ${attrs}>${opts.map((o) => `<option${o === val ? ' selected' : ''}>${o}</option>`).join('')}</select>`;

function itemHtml(it, i, count) {
  const vol = it.packMode === 'dims' && it.dims.every((x) => n(x) > 0) ? (n(it.dims[0]) * n(it.dims[1]) * n(it.dims[2])) / VOL_DIVISOR : null;
  return `<div class="ci-card" data-i="${i}">
    <div class="ci-head"><b>Товар ${i + 1}</b>${count > 1 ? `<button type="button" class="link-btn ci-del" data-del="${i}" aria-label="Удалить товар ${i + 1}">${icon('x')}Удалить</button>` : ''}</div>
    <label class="cf"><span>Название (необязательно)</span><input name="name" value="${esc(it.name)}" maxlength="80" placeholder="Например: кроссовки"></label>
    <div class="cf-row">
      <label class="cf grow"><span>Стоимость товара</span><input name="price" inputmode="decimal" value="${esc(it.price)}" placeholder="0,00" required></label>
      <label class="cf cur"><span>Валюта</span>${sel('currency', it.currency, ['BYN', 'USD', 'CNY'])}</label>
    </div>
    <label class="cf"><span>Вес товара, кг</span><input name="weight" inputmode="decimal" value="${esc(it.weight)}" placeholder="0,000" required></label>
    <div class="cf"><span>Упаковка</span>
      <div class="seg" role="radiogroup" aria-label="Упаковка">${[['none', 'Без упаковки'], ['weight', 'Вес упаковки'], ['dims', 'Габариты']].map(([v, l]) => `<button type="button" role="radio" aria-checked="${it.packMode === v}" data-pack="${v}">${l}</button>`).join('')}</div>
    </div>
    ${it.packMode === 'weight' ? `<div class="cf-sub">
      <label class="cf"><span>Вес упаковки, кг</span><input name="packWeight" inputmode="decimal" value="${esc(it.packWeight)}" placeholder="0,000"></label>
      <label class="chk"><input type="checkbox" name="packIncluded" ${it.packIncluded ? 'checked' : ''}><span>Вес товара выше <b>уже включает</b> упаковку — не прибавлять повторно</span></label></div>` : ''}
    ${it.packMode === 'dims' ? `<div class="cf-sub">
      <div class="cf-row three">${['Длина', 'Ширина', 'Высота'].map((l, k) => `<label class="cf"><span>${l}, см</span><input name="dim${k}" inputmode="decimal" value="${esc(it.dims[k])}" placeholder="0"></label>`).join('')}</div>
      <p class="cf-note">${vol ? `Объёмный вес: <b>${kg(vol)} кг</b> — справочно. ` : ''}Расчёт ведётся по <b>фактическому весу</b>: габариты на стоимость не влияют.</p></div>` : ''}
  </div>`;
}

function formHtml(r) {
  const S = state[r];
  return `<form class="calc-form" novalidate data-route="${r}">
    <section class="cf-block"><h3>${icon('box')}Партия</h3>
      <label class="cf"><span>Общий вес партии, кг</span><input name="totalWeight" inputmode="decimal" value="${esc(S.totalWeight)}" placeholder="Например: 28" required>
      <small>Фактический вес всего груза, который отправляется одной партией.</small></label>
    </section>
    <section class="cf-block"><h3>${icon('cart')}Товары</h3>
      <div class="ci-list">${S.items.map((it, i) => itemHtml(it, i, S.items.length)).join('')}</div>
      ${S.items.length < 30 ? `<button type="button" class="btn btn-ghost btn-sm ci-add" data-add>+ Добавить товар</button>` : ''}
    </section>
    <section class="cf-block"><h3>${icon('truck')}Такси</h3>
      <label class="switch"><input type="checkbox" name="taxiOn" ${S.taxi.on ? 'checked' : ''}><span class="sw" aria-hidden="true"></span><span><b>С учётом такси</b><small>Стоимость поездки делится на всю партию по весу.</small></span></label>
      ${S.taxi.on ? `<div class="cf-row"><label class="cf grow"><span>Стоимость поездки</span><input name="taxiAmount" inputmode="decimal" value="${esc(S.taxi.amount)}" placeholder="0,00"></label><label class="cf cur"><span>Валюта</span>${sel('taxiCurrency', S.taxi.currency, ['RUB', 'BYN', 'USD', 'CNY'])}</label></div>` : ''}
    </section>
    <p class="cf-err" role="alert"></p>
    <button class="btn btn-gold btn-block calc-go" type="submit">${icon('calc')}Рассчитать себестоимость</button>
  </form>`;
}

function resultHtml(res) {
  const one = res.items.length === 1;
  const it0 = res.items[0];
  const curLabel = (it) => (it.currency === 'BYN' ? '' : ` (${money(it.price)} ${it.currency})`);
  return `<div class="cr-card">
    <div class="cr-hero">
      <p class="eyebrow">${esc(ROUTES[res.route].title)} · примерная себестоимость</p>
      <div class="cr-total"><b>≈ ${money(one ? it0.totalByn : res.totals.totalByn)}</b><span>BYN</span></div>
      <p class="cr-usd">≈ ${money(one ? it0.totalUsd : res.totals.totalByn / res.rates.usdByn)} USD${one ? '' : ` · ${res.items.length} товаров`}</p>
    </div>
    <div class="cr-split">
      <div><small>Стоимость товара</small><b>${money(one ? it0.priceByn : res.totals.priceByn)} BYN</b>${one ? `<em>${curLabel(it0).replace(/[()]/g, '')}</em>` : ''}</div>
      <div><small>Доля доставки</small><b>${money(one ? it0.shareByn : res.totals.shareByn)} BYN</b><em>≈ ${money(one ? it0.shareUsd : res.totals.shareByn / res.rates.usdByn)} USD</em></div>
    </div>
    ${one ? '' : `<div class="cr-items">${res.items.map((it, i) => `<div class="cr-item"><div class="cr-item-h"><b>${esc(it.name || `Товар ${i + 1}`)}</b><span>${money(it.totalByn)} BYN</span></div>
      <div class="cr-item-d">Товар ${money(it.priceByn)} BYN${curLabel(it)} + доставка ${money(it.shareByn)} BYN · вес в расчёте ${kg(it.weightUsed)} кг</div></div>`).join('')}</div>`}
    <ul class="cr-meta">
      <li>${icon('route')}<span>Доставка за 1 кг</span><b>${money(res.perKg.byn)} BYN <em>≈ ${money(res.perKg.usd)} USD</em></b></li>
      <li>${icon('box')}<span>Общий вес партии</span><b>${kg(res.totalWeight)} кг</b></li>
      ${res.items.map((it, i) => `<li>${icon('doc')}<span>Вес в расчёте${one ? '' : ` · ${esc(it.name || `товар ${i + 1}`)}`}</span><b>${kg(it.weightUsed)} кг <em>${it.packCounted ? `товар ${kg(it.weight)} + упаковка ${kg(it.packWeight)}` : it.packIncluded ? 'упаковка уже в весе товара' : 'без упаковки'}${it.volumetric ? ` · объёмный ${kg(it.volumetric)} кг справочно` : ''}</em></b></li>`).join('')}
      <li>${icon('truck')}<span>Такси</span><b>${res.taxiIncluded ? 'учтено' : 'не учитывалось'}</b></li>
      <li>${icon('clock')}<span>Курс ${esc(res.rates.source === 'test' ? '' : 'НБ РБ ')}на</span><b>${esc(fmtDate(res.rates.date))} <em>1 USD = ${money(res.rates.usdByn)} BYN</em></b></li>
    </ul>
    ${res.rates.stale ? '<p class="cr-stale">Свежий курс сейчас недоступен — использован последний официальный курс НБ РБ на указанную дату.</p>' : ''}
    <aside class="callout warning cr-warn"><span class="ci">${icon('alert')}</span><div><b class="ct">Ориентировочный расчёт</b>${esc(DISCLAIMER)}</div></aside>
  </div>`;
}

export function calcView(view, sub) {
  const r = ROUTES[sub] ? sub : 'msk';
  view.innerHTML = `<div class="page calc-page">
    <div class="section-head"><p class="eyebrow">Инструменты</p><h2>Калькуляторы</h2>
      <p>Примерная себестоимость товара с учётом доставки. Расходы на перевозку распределяются по весу между всеми товарами партии. Валюты пересчитываются по официальному курсу Национального банка РБ.</p></div>
    <nav class="calc-switch" aria-label="Выбор калькулятора">${Object.entries(ROUTES).map(([k, v]) => `<a href="#/calc/${k}" class="calc-pick${k === r ? ' active' : ''}"${k === r ? ' aria-current="page"' : ''}>
      <span class="cp-glyph" aria-hidden="true">${v.glyph}</span><span class="cp-ico">${icon('route')}</span><b>${esc(v.title)}</b><small>${esc(v.sub)}</small></a>`).join('')}</nav>
    <div class="calc-layout"><div class="calc-col" id="calcForm"></div><div class="calc-col"><div class="calc-result" id="calcResult" aria-live="polite"></div></div></div>
  </div>`;
  const formBox = view.querySelector('#calcForm'), resBox = view.querySelector('#calcResult');
  const S = state[r];
  const showResult = () => {
    resBox.innerHTML = S.result ? resultHtml(S.result) : `<div class="cr-empty"><span class="cr-empty-ico">${icon('calc')}</span><b>${esc(ROUTES[r].title)}</b><p>Заполните данные партии и товаров и нажмите «Рассчитать себестоимость».</p></div>`;
  };
  // Сохраняем введённые значения в состояние (без перерисовки, чтобы не сбивать фокус)
  const sync = (form) => {
    S.totalWeight = form.totalWeight.value;
    S.taxi.on = form.taxiOn.checked;
    if (form.taxiAmount) { S.taxi.amount = form.taxiAmount.value; S.taxi.currency = form.taxiCurrency.value; }
    form.querySelectorAll('.ci-card').forEach((c) => {
      const it = S.items[+c.dataset.i], q = (nm) => c.querySelector(`[name="${nm}"]`);
      it.name = q('name').value; it.price = q('price').value; it.currency = q('currency').value; it.weight = q('weight').value;
      if (q('packWeight')) { it.packWeight = q('packWeight').value; it.packIncluded = q('packIncluded').checked; }
      if (q('dim0')) it.dims = [0, 1, 2].map((k) => q(`dim${k}`).value);
    });
  };
  const draw = () => {
    formBox.innerHTML = formHtml(r);
    const form = formBox.querySelector('form');
    form.addEventListener('input', (e) => { sync(form); if (/^dim/.test(e.target.name)) { const p = e.target.closest('.ci-card').querySelector('.cf-note'); const it = S.items[+e.target.closest('.ci-card').dataset.i]; if (p) { const ok = it.dims.every((x) => n(x) > 0); p.innerHTML = `${ok ? `Объёмный вес: <b>${kg((n(it.dims[0]) * n(it.dims[1]) * n(it.dims[2])) / VOL_DIVISOR)} кг</b> — справочно. ` : ''}Расчёт ведётся по <b>фактическому весу</b>: габариты на стоимость не влияют.`; } } });
    form.addEventListener('change', (e) => { sync(form); if (e.target.name === 'taxiOn') draw(); });
    form.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.pack) { sync(form); S.items[+b.closest('.ci-card').dataset.i].packMode = b.dataset.pack; draw(); }
      if (b.dataset.del !== undefined) { sync(form); S.items.splice(+b.dataset.del, 1); draw(); }
      if (b.hasAttribute('data-add')) { sync(form); S.items.push(blankItem()); draw(); formBox.querySelector('.ci-card:last-child input[name="name"]')?.focus(); }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); sync(form);
      const err = form.querySelector('.cf-err'), btn = form.querySelector('.calc-go');
      err.textContent = '';
      if (!(n(S.totalWeight) > 0)) { err.textContent = 'Укажите общий вес партии.'; form.totalWeight.focus(); return; }
      for (const [i, it] of S.items.entries()) {
        if (!(n(it.price) >= 0) || it.price === '') { err.textContent = `Укажите стоимость товара ${i + 1}.`; return; }
        if (!(n(it.weight) > 0)) { err.textContent = `Укажите вес товара ${i + 1}.`; return; }
      }
      const body = {
        route: r, totalWeight: n(S.totalWeight),
        taxi: { on: S.taxi.on, amount: S.taxi.on ? n(S.taxi.amount) || 0 : 0, currency: S.taxi.currency },
        items: S.items.map((it) => ({ name: it.name, price: n(it.price), currency: it.currency, weight: n(it.weight), packMode: it.packMode, packWeight: n(it.packWeight) || 0, packIncluded: it.packIncluded, dims: it.dims.map(n) })),
      };
      btn.disabled = true; btn.classList.add('loading');
      try {
        const res = await fetch('/api/calc', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const d = await res.json().catch(() => ({}));
        if (!res.ok || !d.ok) { S.result = null; showResult(); err.textContent = d.message || (res.status === 404 ? 'Калькулятор работает только на опубликованном сайте.' : 'Не удалось выполнить расчёт. Попробуйте позже.'); return; }
        S.result = d.result; showResult();
        if (matchMedia('(max-width:999px)').matches) resBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch { err.textContent = 'Нет связи с сервером. Проверьте интернет.'; }
      finally { btn.disabled = false; btn.classList.remove('loading'); }
    });
  };
  draw(); showResult();
}

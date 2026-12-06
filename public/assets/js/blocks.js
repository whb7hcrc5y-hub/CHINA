// Рендер учебных блоков. Каждый тип блока — функция (block, lesson) → HTML.
// Интерактивные блоки инициализируются функцией mountBlocks(root, lesson).
import { fmt, icon, esc, pad } from './format.js';
import { store } from './store.js';
import { CONFIG } from '../../content/config.js';
import { mountRoute } from './route-map.js';

const R = {
  p: (b) => `<p>${fmt(b.html)}</p>`,
  h3: (b) => `<h3>${fmt(b.text)}</h3>`,
  list: (b) => `<ul class="blist">${b.items.map((i) => `<li>${fmt(i)}</li>`).join('')}</ul>`,
  steps: (b) => `<ol class="steps">${b.items.map((i, k) => `<li><span class="sn">${k + 1}</span><div>${fmt(i)}</div></li>`).join('')}</ol>`,
  path: (b) => `<div class="pathline"><span class="pl">${esc(b.label || 'Путь в приложении')}:</span>${b.items.map((i) => `<span class="pc">${esc(i)}</span>`).join(icon('arrow'))}</div>`,
  callout: (b) => {
    const ico = { important: 'info', tip: 'bulb', warning: 'alert' }[b.kind] || 'info';
    const title = b.title || { important: 'Важно', tip: 'Совет', warning: 'Осторожно' }[b.kind];
    return `<aside class="callout ${b.kind}"><span class="ci">${icon(ico)}</span><div><b class="ct">${esc(title)}</b>${fmt(b.html)}</div></aside>`;
  },
  grid: (b) => `<div class="cards">${b.items.map((c) => `<div class="icard reveal"><span class="ii">${icon(c.icon)}</span><h4>${fmt(c.title)}</h4><p>${fmt(c.text)}</p></div>`).join('')}</div>`,
  compare: (b) => `<div class="tbl-wrap"><table class="tbl"><thead><tr>${b.head.map((h) => `<th>${fmt(h)}</th>`).join('')}</tr></thead><tbody>${b.rows
    .map((r) => `<tr>${r.map((c, i) => `<td data-h="${esc(b.head[i] || '')}">${fmt(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,
  figure: (b) => b.src
    ? `<figure class="fig"><img src="${esc(b.src)}" alt="${esc(b.alt || b.caption || '')}" loading="lazy" decoding="async">${b.caption ? `<figcaption>${fmt(b.caption)}</figcaption>` : ''}</figure>`
    : `<figure class="fig"><div class="fig-ph">${icon('image')}<div><b>${esc(b.placeholder || 'Место для изображения')}</b><br><small>Добавьте файл в /assets/img/lessons/ и укажите путь в поле src этого блока</small></div></div>${b.caption ? `<figcaption>${fmt(b.caption)}</figcaption>` : ''}</figure>`,
  flow: (b) => `<div class="flow ${b.big ? 'big' : ''}">${b.items.map((i) => `<span>${esc(i)}</span>`).join(icon('arrow'))}</div>`,
  example: (b) => `<div class="example"><b class="et">${icon('flag')}${esc(b.title || 'Пример')}</b><div>${fmt(b.html)}</div></div>`,
  author: (b) => `<div class="author"><b class="at">${icon('pen')}${esc(b.title || 'Заполнит автор')}</b><div>${fmt(b.html)}</div></div>`,
  mistakes: (b) => `<div class="mistakes">${b.items.map((m) => `<div class="mistake reveal"><span class="mx">${icon('x')}</span><div><b>${fmt(m.title)}</b><p>${fmt(m.text)}</p></div></div>`).join('')}</div>`,
  qa: (b) => `<div class="qa">${b.items.map((q) => `<details><summary>${fmt(q.q)}</summary><div>${fmt(q.a)}</div></details>`).join('')}</div>`,
  checklist: (b) => {
    const st = store.checks(b.id);
    return `<div class="checklist" data-cl="${esc(b.id)}"><div class="cl-head"><b>${esc(b.title || 'Чек‑лист')}</b><span class="cl-count"></span></div><div class="cl-bar"><i></i></div>${b.items
      .map((it, i) => `<label><input type="checkbox" data-i="${i}" ${st[i] ? 'checked' : ''}><span class="box">${icon('check')}</span><span>${fmt(it)}</span></label>`).join('')}</div>`;
  },
  questions: (b) => `<div class="qcards">${b.items.map((q) => `<article class="qcard reveal ${q.task ? 'task-q' : ''}"><span class="qn">${esc(q.n)}</span><div class="qt">${esc(q.n)} · ${esc(q.title)}</div><h4>${fmt(q.q)}</h4><p>${fmt(q.text)}</p>${q.task ? `<p><a href="#task-video">${icon('video', 'inl')} Обязательное задание — ниже</a></p>` : ''}<div class="qok">${icon('check')}<span>${fmt(q.ok)}</span></div><div class="qbad">${icon('x')}<span>${fmt(q.bad)}</span></div></article>`).join('')}</div>`,
  task: (b) => {
    const now = new Date();
    const d = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()}`;
    return `<div class="task" id="task-video"><div class="tt">${icon('video')}Задание</div><h4>${esc(b.title)}</h4><p>${fmt(b.html)}</p>
      <div class="paper"><div class="paper-note"><div class="pn1">Ваше Имя</div><div class="pn2">${d}</div></div>
      <ul class="video-req">${['Листок с именем и сегодняшней датой', 'Территория склада', 'Вход на склад', 'Реальные процессы: приёмка, упаковка, стеллажи'].map((x) => `<li>${icon('check')}${x}</li>`).join('')}</ul></div>
      <p>${fmt(b.extra)}</p></div>`;
  },
  calc: () => `<div class="calc" data-calc><h4>${icon('calc')}Калькулятор объёма и веса</h4>
    <p>Посчитайте объём, плотность и объёмный вес своей коробки. Тариф введите из прайса вашего карго — мы не подставляем цены.</p>
    <div class="calc-grid">
      <label>Длина, см<input inputmode="decimal" name="l" value="60"></label>
      <label>Ширина, см<input inputmode="decimal" name="w" value="40"></label>
      <label>Высота, см<input inputmode="decimal" name="h" value="40"></label>
      <label>Вес, кг<input inputmode="decimal" name="kg" value="12"></label>
      <label>Делитель<select name="div"><option value="5000">5000</option><option value="6000" selected>6000</option><option value="7000">7000</option></select></label>
      <label>Тариф за кг<input inputmode="decimal" name="rate" placeholder="из прайса карго"></label>
    </div>
    <div class="calc-out">
      <div><small>Объём</small><b data-o="vol">—</b></div>
      <div><small>Плотность</small><b data-o="den">—</b></div>
      <div><small>Объёмный вес</small><b data-o="vw">—</b></div>
      <div class="wide"><small>Расчётный вес (больший из фактического и объёмного) · стоимость перевозки по тарифу</small><b data-o="bill">—</b></div>
    </div>
    <p class="calc-note">Делитель и способ расчёта (по весу, объёму или плотности) устанавливает перевозчик — уточните их у своего карго. Расчёт не включает упаковку, страховку и дополнительные сборы.</p></div>`,
  route: () => '<div class="route" data-route></div>',
  feature: (b) => `<div class="feature-box"><small>${esc(b.label)}</small><b class="cn">${esc(b.value)}</b>${b.note ? `<p>${fmt(b.note)}</p>` : ''}</div>`,
  commands: (b) => `<div class="cmds">${b.items.map((c) => `<div class="cmd"><div><b>${fmt(c.title)}</b><p>${fmt(c.text)}</p></div><div class="cmd-code"><code>${esc(c.cmd)}</code><button type="button" class="btn btn-ghost btn-sm" data-copy-cmd="${esc(c.cmd)}">Копировать</button></div></div>`).join('')}</div>`,
  codes: (b) => `<div class="codes-ex">${b.items.map((c) => `<div><small>${esc(c.label)}</small><code>${c.parts ? c.parts.map((p) => `<span class="cp" data-tip="${esc(p.tip)}" tabindex="0">${esc(p.v)}</span>`).join('') : esc(c.value)}</code>${c.text ? `<p>${fmt(c.text)}</p>` : ''}</div>`).join('')}</div>`,
  services: () => {
    const s = CONFIG.services || {};
    const self = s.selfBuyout?.text ? `<aside class="callout important"><span class="ci">${icon('user')}</span><div><b class="ct">${esc(s.selfBuyout.title)}</b>${fmt(s.selfBuyout.text)}</div></aside>` : '';
    const pod = s.podSebya?.text ? `<aside class="callout tip"><span class="ci">${icon('box')}</span><div><b class="ct">${esc(s.podSebya.title)}</b>${fmt(s.podSebya.text)}</div></aside>` : '';
    return self + pod;
  },
  waybill: (b, L) => {
    const W = L.waybill, F = (id) => W.fields.find((f) => f.id === id);
    const fb = (id, cls = '') => { const f = F(id); return `<button type="button" class="wb-f wide ${cls}" data-f="${esc(id)}"><span>${esc(f.label)}</span><b>${esc(f.value)}</b><i class="q" aria-hidden="true">?</i></button>`; };
    const th = (id, txt) => `<th><button type="button" class="wb-th" data-f="${esc(id)}">${txt}<i class="q" aria-hidden="true">?</i></button></th>`;
    const rows = W.items.map((r, i) => `<tr class="${i >= 8 ? 'wb-more' : ''}"><td>${i + 1}</td><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td><td>${esc(r[3])}</td></tr>`).join('');
    return `<div class="waybill-wrap" data-waybill><div class="waybill letter" role="group" aria-label="Образец сопроводительного письма">
      <div class="wb-head"><div><b>${esc(W.title)}</b><small>Образец · все данные вымышлены</small></div><div class="wb-stamp">ОБРАЗЕЦ</div></div>
      <div class="wb-fields">${fb('sender')}${fb('from')}${fb('to')}${fb('addr')}</div>
      <button type="button" class="wb-f wide wb-decl" data-f="decl"><span>Подтверждение отправителя</span><b>${esc(W.declaration)}</b><i class="q" aria-hidden="true">?</i></button>
      <div class="wb-title2">ОПИСЬ ГРУЗА</div>
      <div class="wb-table-wrap"><table class="wb-table collapsed"><thead><tr><th>№</th>${th('c-name', 'Наименование товара (точное название)')}${th('c-qty', 'Кол-во единиц')}${th('c-unit', 'Единица измерения')}${th('c-sum', 'Общая стоимость в бел. рублях')}</tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><td colspan="4"><button type="button" class="wb-th" data-f="total">ИТОГОВАЯ СТОИМОСТЬ:<i class="q" aria-hidden="true">?</i></button></td><td><b>${esc(W.total)}</b></td></tr></tfoot></table></div>
      <button type="button" class="btn btn-ghost btn-sm wb-toggle" data-wb-toggle>Показать всю опись (${W.items.length} позиции)</button>
      <div class="wb-foot"><b>ВАЖНО.</b> ${esc(W.note)}</div></div>
      <div class="wb-explain" aria-live="polite"></div></div>`;
  },
  video: () => videoHtml(CONFIG.authorVideo, 'Видеообращение автора', 'Здесь появится видео с личными рекомендациями автора курса. Чтобы добавить его, укажите ссылку в content/config.js → authorVideo.'),
  finish: () => '<div class="finish" data-finish></div>',
};

/** Видео: Bunny (защищённое), Vimeo/YouTube (по нажатию), файл или аккуратное место-заглушка. */
export function videoHtml(v, title, empty) {
  if (v && v.type === 'telegram') return `<a class="video tg-video" href="${esc(v.url)}" target="_blank" rel="noopener">
    <span class="tg-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M21.5 4.3 2.9 11.5c-1.3.5-1.3 1.2-.2 1.5l4.8 1.5 1.8 5.6c.2.6.1.9.8.9.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.2-15c.3-1.3-.5-1.9-1.6-1.7zM8.3 14.2l9.8-6.2c.5-.3.9-.1.5.2l-8.1 7.3-.3 3.4z"/></svg></span>
    <b>${esc(title)}</b><small>Видео хранятся в закрытом Telegram‑канале курса</small>
    <span class="btn btn-gold tg-btn">Смотреть видеоурок в Telegram</span></a>`;
  if (!v) return `<div class="video"><div class="video-ph"><div><span class="vp-ico">${icon('video')}</span><b>${esc(title)}</b><small>${esc(empty)}</small></div></div></div>`;
  if (v.type === 'bunny') return `<div class="video" data-bunny="${esc(v.videoId)}"><div class="video-ph"><div><b>${esc(title)}</b><small>Защищённое видео: ссылка выдаётся сервером только вошедшим ученикам</small></div></div><button class="video-play" type="button" aria-label="Смотреть видео"><span>${icon('play')}</span></button></div>`;
  if (v.type === 'file') return `<div class="video"><video controls playsinline preload="metadata" src="${esc(v.src)}" ${v.poster ? `poster="${esc(v.poster)}"` : ''}></video></div>`;
  return `<div class="video" data-embed="${esc(v.type)}" data-id="${esc(v.id)}"><div class="video-ph"><div><b>${esc(title)}</b><small>Нажмите, чтобы загрузить видео</small></div></div><button class="video-play" type="button" aria-label="Смотреть видео"><span>${icon('play')}</span></button></div>`;
}

export function renderBlock(b, L) {
  const fn = R[b.t];
  if (!fn) { console.warn('Неизвестный блок', b.t); return ''; }
  return fn(b, L);
}

/* ───────── Интерактивность ───────── */
function mountChecklist(el) {
  const id = el.dataset.cl;
  const boxes = [...el.querySelectorAll('input')];
  const upd = () => {
    const n = boxes.filter((b) => b.checked).length;
    el.querySelector('.cl-count').textContent = `${n} из ${boxes.length}`;
    el.querySelector('.cl-bar i').style.width = `${(n / boxes.length) * 100}%`;
    el.classList.toggle('complete', n === boxes.length);
  };
  boxes.forEach((b) => b.addEventListener('change', () => { store.setCheck(id, +b.dataset.i, b.checked); upd(); }));
  upd();
}

function mountCalc(el) {
  const num = (n) => { const v = parseFloat(String(el.querySelector(`[name=${n}]`).value).replace(',', '.')); return Number.isFinite(v) && v > 0 ? v : 0; };
  const f = (v, d = 2) => v.toLocaleString('ru-RU', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  const out = (k, v) => (el.querySelector(`[data-o=${k}]`).textContent = v);
  const calc = () => {
    const l = num('l'), w = num('w'), h = num('h'), kg = num('kg'), div = num('div'), rate = num('rate');
    const vol = (l * w * h) / 1e6;
    const vw = div ? (l * w * h) / div : 0;
    out('vol', vol ? `${f(vol, 3)} м³` : '—');
    out('den', vol && kg ? `${f(kg / vol, 0)} кг/м³` : '—');
    out('vw', vw ? `${f(vw, 1)} кг` : '—');
    const bill = Math.max(kg, vw);
    out('bill', bill ? `${f(bill, 1)} кг${rate ? ` · ≈ ${f(bill * rate, 2)} (в валюте тарифа)` : ' · введите тариф'}` : '—');
  };
  el.addEventListener('input', calc);
  calc();
}

function mountWaybill(el, L) {
  const fields = L.waybill.fields;
  const exp = el.querySelector('.wb-explain');
  const btns = fields.map((f) => el.querySelector(`[data-f="${f.id}"]`));
  el.querySelector('[data-wb-toggle]')?.addEventListener('click', (e) => {
    const t = el.querySelector('.wb-table'); const c = t.classList.toggle('collapsed');
    e.currentTarget.textContent = c ? `Показать всю опись (${L.waybill.items.length} позиции)` : 'Свернуть опись';
  });
  let cur = 0;
  const show = (i, focus) => {
    cur = (i + fields.length) % fields.length;
    const f = fields[cur];
    btns.forEach((b) => b && b.classList.toggle('sel', b.dataset.f === f.id));
    exp.innerHTML = `<p class="eyebrow">Поле ${cur + 1} из ${fields.length} · ${esc(f.group)}</p><h4>${esc(f.label)}</h4>
      <div class="ex-val">В примере: <b>${esc(f.value)}</b></div><p>${fmt(f.hint)}</p>
      <div class="wb-nav"><button type="button" class="btn btn-ghost btn-sm" data-d="-1">${icon('arrowL')}Назад</button><button type="button" class="btn btn-ghost btn-sm" data-d="1">Далее${icon('arrow')}</button></div>`;
    if (focus && matchMedia('(max-width:999px)').matches) exp.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  btns.forEach((b, i) => b && b.addEventListener('click', () => show(i, true)));
  exp.addEventListener('click', (e) => { const d = e.target.closest('[data-d]'); if (d) show(cur + +d.dataset.d, false); });
  show(0, false);
}

function mountBunny(el) {
  el.querySelector('.video-play').addEventListener('click', async () => {
    el.querySelector('.video-ph small').textContent = 'Загрузка…';
    try {
      const r = await fetch('/api/video?id=' + encodeURIComponent(el.dataset.bunny), { credentials: 'same-origin' });
      const d = await r.json();
      if (!d.ok) throw new Error(d.message || 'Видео недоступно');
      el.innerHTML = `<iframe src="${esc(d.url)}" title="Видео автора" loading="lazy" allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
    } catch (e) { el.querySelector('.video-ph small').textContent = e.message || 'Видео недоступно'; }
  });
}

function mountVideo(el) {
  const btn = el.querySelector('.video-play');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const id = encodeURIComponent(el.dataset.id);
    const src = el.dataset.embed === 'vimeo'
      ? `https://player.vimeo.com/video/${id}?autoplay=1`
      : `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
    el.innerHTML = `<iframe src="${src}" title="Видео автора" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>`;
  });
}

function mountFinish(el, lessons) {
  const render = () => {
    const done = store.doneCount();
    const all = done >= lessons.length;
    const sparks = matchMedia('(prefers-reduced-motion: reduce)').matches ? '' :
      Array.from({ length: 18 }, (_, i) => `<i class="spark" style="left:${5 + Math.random() * 90}%;bottom:${Math.random() * 40}%;animation-delay:${(i * 0.21).toFixed(2)}s"></i>`).join('');
    el.innerHTML = `${sparks}<div class="seal">完成</div>
      <h3>${all ? 'Поздравляем с завершением обучения!' : 'Вы почти у цели!'}</h3>
      <p>${all ? 'Вы прошли весь путь — от регистрации в WeChat до получения груза в Беларуси. Теперь у вас есть система, чтобы покупать в Китае осознанно и безопасно.' : 'Отметьте пройденные уроки, чтобы завершить курс. Вернуться к любому уроку можно через содержание.'}</p>
      <div class="stats"><div><b>${done}/${lessons.length}</b><small>уроков пройдено</small></div><div><b>${lessons.length}</b><small>памяток</small></div><div><b>10</b><small>этапов маршрута</small></div></div>
      <div class="hero-cta" style="justify-content:center">${all ? '' : '<a class="btn btn-gold" href="#/lessons">К списку уроков</a>'}<a class="btn btn-ghost" href="#/memo/8">${icon('doc')}Итоговая памятка</a></div>`;
  };
  render();
  const off = store.on(render);
  return off;
}

export function mountBlocks(root, L, lessons) {
  const cleanups = [];
  root.querySelectorAll('[data-copy-cmd]').forEach((b) => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copyCmd); b.textContent = 'Скопировано'; } catch { b.textContent = 'Выделите и скопируйте'; }
    setTimeout(() => (b.textContent = 'Копировать'), 1600);
  }));
  root.querySelectorAll('[data-cl]').forEach(mountChecklist);
  root.querySelectorAll('[data-calc]').forEach(mountCalc);
  root.querySelectorAll('[data-waybill]').forEach((el) => mountWaybill(el, L));
  root.querySelectorAll('[data-embed]').forEach(mountVideo);
  root.querySelectorAll('[data-bunny]').forEach(mountBunny);
  root.querySelectorAll('[data-finish]').forEach((el) => cleanups.push(mountFinish(el, lessons)));
  root.querySelectorAll('[data-route]').forEach((el) => cleanups.push(mountRoute(el, L.route)));
  return () => cleanups.forEach((fn) => fn && fn());
}

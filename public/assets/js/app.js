// CN LOGISTICS & SOURCING — учебный кабинет (SPA на hash-маршрутах)
//   #/              главная
//   #/lessons       содержание курса
//   #/lesson/3      урок, #/lesson/3/address — раздел урока
//   #/memo/3        памятка к уроку
//   #/search?q=...  поиск по материалам
import { LESSONS } from '../../content/lessons/index.js';
import { CONFIG } from '../../content/config.js';
import { store } from './store.js';
import { fmt, plain, icon, esc, pad, cover } from './format.js';
import { renderBlock, mountBlocks, videoHtml } from './blocks.js';
import { mountHero } from './hero.js';
import { initMusic } from './music.js';
import { calcView } from './calc.js';
import { UPDATES } from '../../content/updates.js';
import { createOnboarding } from './onboarding.js';
import { mountDeliveryMap } from './delivery-map.js';
import { startTimekeeper, timekeeper, fmtHMS, fmtClock } from './timekeeper.js';

const $ = (s, r = document) => r.querySelector(s);
const view = $('#view');
const total = LESSONS.length;
const byN = (n) => LESSONS.find((l) => l.n === +n);
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let cleanup = [];
let heroCleanup = null;

/* ───────── Toast ───────── */
const toastEl = $('#toast');
let toastTimer = 0;
function toast(html, actions = [], ico = 'info', ms = 0) {
  clearTimeout(toastTimer);
  const icoSvg = ico === 'music' ? '<svg viewBox="0 0 24 24"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>' : icon(ico);
  toastEl.innerHTML = `<span class="toast-ico">${icoSvg}</span><p>${html}</p>${actions.length ? `<div class="tbtns">${actions.map((a, i) => `<button type="button" class="btn btn-sm ${a.primary ? 'btn-gold' : 'btn-ghost'}" data-a="${i}">${esc(a.label)}</button>`).join('')}</div>` : ''}`;
  toastEl.hidden = false;
  toastEl.onclick = (e) => { const b = e.target.closest('[data-a]'); if (!b) return; toastEl.hidden = true; actions[+b.dataset.a].fn?.(); };
  const life = ms || (actions.length ? 14000 : 3200);
  toastTimer = setTimeout(() => (toastEl.hidden = true), life);
}

/* ───────── Tooltips ───────── */
const tip = $('#tooltip');
let tipFor = null;
function showTip(el) {
  const text = el.dataset.tip; if (!text) return;
  tipFor = el;
  const title = el.dataset.tipTitle;
  tip.innerHTML = (title && title !== text ? `<b>${esc(title)}</b>` : '') + esc(text);
  tip.hidden = false;
  const r = el.getBoundingClientRect(), tr = tip.getBoundingClientRect();
  let x = r.left + r.width / 2 - tr.width / 2; x = Math.max(12, Math.min(innerWidth - tr.width - 12, x));
  let y = r.top - tr.height - 10; if (y < 70) y = r.bottom + 10;
  tip.style.left = `${x}px`; tip.style.top = `${y}px`;
}
const hideTip = () => { tip.hidden = true; tipFor = null; };
document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const el = e.target.closest('[data-tip]'); if (el) showTip(el); else if (tipFor) hideTip(); });
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-tip]');
  if (el && !el.closest('a,button')) { if (tipFor === el) hideTip(); else showTip(el); }
  else if (tipFor && !e.target.closest('#tooltip')) hideTip();
});
document.addEventListener('focusin', (e) => { const el = e.target.closest?.('[data-tip]'); if (el && el.matches(':focus-visible')) showTip(el); });
document.addEventListener('focusout', hideTip);
addEventListener('scroll', () => tipFor && hideTip(), { passive: true });

/* ───────── Reveal on scroll ───────── */
const io = 'IntersectionObserver' in window ? new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px' }) : null;
function reveal(root) { root.querySelectorAll('.reveal').forEach((el) => (io && !reduceMotion() ? io.observe(el) : el.classList.add('in'))); }

/* ───────── Progress UI ───────── */
function statusOf(n) { return store.isDone(n) ? 'done' : store.get().visited[n] ? 'visited' : ''; }
function badge(n) {
  const s = statusOf(n);
  if (s === 'done') return `<span class="badge done">${icon('check')}Пройден</span>`;
  if (s === 'visited') return '<span class="badge progress">В процессе</span>';
  return '<span class="badge">Не начат</span>';
}
function updateProgress() {
  const d = store.doneCount();
  $('#topProgress .tp-bar i').style.width = `${(d / total) * 100}%`;
  $('#topProgress .tp-num').textContent = `${d}/${total}`;
  renderDrawer(); renderSidebar();
}
store.on(updateProgress);

/* ───────── Drawer (содержание) ───────── */
const drawer = $('#drawer');
let lastFocus = null;
function renderDrawer() {
  const cur = currentLessonN();
  $('#drawerBody').innerHTML = `<ul class="dl">${LESSONS.map((l) => `<li><a href="#/lesson/${l.n}" class="${cur === l.n ? 'current' : ''}">
    <picture><source type="image/webp" srcset="/assets/img/covers/${l.cover.src}-720.webp"><img src="/assets/img/covers/${l.cover.src}.jpg" alt="" loading="lazy" width="64" height="40"></picture>
    <span><small>Урок ${pad(l.n)}</small><b>${esc(l.title)}</b><small>${esc(l.subtitle)}</small></span>
    <span class="st ${statusOf(l.n)}" aria-label="${statusOf(l.n) === 'done' ? 'Пройден' : statusOf(l.n) === 'visited' ? 'В процессе' : 'Не начат'}">${statusOf(l.n) === 'done' ? icon('check') : ''}</span></a></li>`).join('')}</ul>`;
}
function openDrawer() { lastFocus = document.activeElement; renderDrawer(); drawer.hidden = false; document.body.style.overflow = 'hidden'; drawer.querySelector('[data-close]:not(.drawer-backdrop)').focus(); }
function closeDrawer() { if (drawer.hidden) return; drawer.hidden = true; document.body.style.overflow = ''; lastFocus?.focus?.({ preventScroll: true }); }
$('#contentsBtn').addEventListener('click', openDrawer);
drawer.addEventListener('click', (e) => { if (e.target.closest('[data-close]') || e.target.closest('a')) closeDrawer(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeDrawer();
  if (e.key === 'Tab' && !drawer.hidden) {
    const f = [...drawer.querySelectorAll('a,button')].filter((x) => x.offsetParent);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }
});

/* ───────── Sidebar ───────── */
function renderSidebar() {
  const side = $('#sidebar');
  const cur = currentLessonN();
  const d = store.doneCount();
  side.innerHTML = `<div class="side-inner"><div class="side-progress"><div class="row"><span class="muted">Пройдено уроков</span><b>${d}/${total}</b></div><div class="tp-bar" style="width:100%"><i style="width:${(d / total) * 100}%"></i></div></div>
    <a href="#/calc" class="side-tool${parse().parts[0] === 'calc' ? ' current' : ''}"><span class="side-num">${icon('calc')}</span><span class="side-title">Калькуляторы<small>Себестоимость с доставкой</small></span></a>
    <p class="side-cap">Уроки</p>
    <ul class="side-list">${LESSONS.map((l) => `<li class="${store.isDone(l.n) ? 'done' : ''}"><a href="#/lesson/${l.n}" class="${cur === l.n ? 'current' : ''}" style="--accent:${l.accent}"><span class="side-num">${store.isDone(l.n) ? icon('check') : pad(l.n)}</span><span class="side-title">${esc(l.title)}<small>${esc(l.subtitle)}</small></span></a>
      ${cur === l.n ? `<ul class="side-sub">${l.sections.map((s) => `<li><a href="#/lesson/${l.n}/${s.id}" data-sec="${s.id}">${esc(s.title)}</a></li>`).join('')}<li><a href="#/memo/${l.n}">Памятка к уроку</a></li></ul>` : ''}</li>`).join('')}</ul></div>`;
}

/* ───────── Router ───────── */
function parse() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, q] = h.split('?');
  const parts = path.split('/').filter(Boolean);
  return { parts, q: new URLSearchParams(q || '') };
}
function currentLessonN() { const { parts } = parse(); return (parts[0] === 'lesson' || parts[0] === 'memo') ? +parts[1] : 0; }

function setNav(key) {
  document.querySelectorAll('.bottombar [data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === key));
}

/* ───────── Часы и время на сайте ───────── */
function renderTimeWidget(el) {
  el.classList.add('timecard');
  el.innerHTML = `<div class="tc-clock"><span class="tc-dot" aria-hidden="true"></span><div><span class="tc-time">—</span><span class="tc-date"></span></div></div>
    <div class="tc-stats">
      <div><small>Это посещение</small><b class="tc-ses">00:00:00</b></div>
      <div><small>Всего на сайте</small><b class="tc-tot">00:00:00</b></div>
    </div>`;
  const time = el.querySelector('.tc-time'), date = el.querySelector('.tc-date'), ses = el.querySelector('.tc-ses'), tot = el.querySelector('.tc-tot');
  return timekeeper.subscribe((st) => {
    time.textContent = fmtClock(st.clock);
    date.textContent = st.clock.toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'short' });
    ses.textContent = fmtHMS(st.session); tot.textContent = fmtHMS(st.total);
    el.classList.toggle('idle', !!st.idle);
  });
}
function mountTimeWidgets(root) { const subs = [...root.querySelectorAll('[data-time-widget]')].map(renderTimeWidget); return () => subs.forEach((u) => u && u()); }

let lastPathKey = '';
function route() {
  const { parts, q } = parse();
  const key = parts.slice(0, 2).join('/');
  const sameView = key === lastPathKey && parts[0] === 'lesson';
  if (sameView) { scrollToSection(parts[2]); return; }
  lastPathKey = key;
  cleanup.forEach((fn) => fn && fn()); cleanup = [];
  hideTip(); closeDrawer();
  let n;
  document.body.classList.remove('has-side');
  $('#topbar').classList.remove('on-hero');
  if (parts[0] === 'lesson' && (n = byN(parts[1]))) { lessonView(n, parts[2]); setNav('lessons'); }
  else if (parts[0] === 'memo' && (n = byN(parts[1]))) { memoView(n, q.has('print')); setNav('lessons'); }
  else if (parts[0] === 'lessons') { lessonsView(); setNav('lessons'); }
  else if (parts[0] === 'search') { searchView(q.get('q') || ''); setNav('search'); }
  else if (parts[0] === 'calc') { document.body.classList.add('has-side'); calcView(view, parts[1]); setNav('calc'); }
  else { homeView(); setNav('home'); }
  renderSidebar();
  cleanup.push(mountTimeWidgets(view));
  view.classList.remove('view-enter'); void view.offsetWidth; view.classList.add('view-enter');
  reveal(view);
  if (parts[0] !== 'lesson' || !parts[2]) window.scrollTo(0, 0);
}
addEventListener('hashchange', route);

/* ───────── Home ───────── */
function homeView() {
  const d = store.doneCount();
  const last = store.get().last;
  const lastL = last && byN(last.n);
  const firstUndone = LESSONS.find((l) => !store.isDone(l.n)) || LESSONS[0];
  const cont = lastL || firstUndone;
  view.innerHTML = `
  <section class="hero" aria-labelledby="heroTitle">
    <div class="hero-scene" aria-hidden="true"></div>
    <div class="hero-shade" aria-hidden="true"></div>
    <div class="hero-road" aria-hidden="true"></div>
    <div class="hero-inner hero-title-reveal">
      <p class="eyebrow">Интерактивный учебный кабинет</p>
      <h1 id="heroTitle"><span class="l1">CN LOGISTICS<br>&amp; SOURCING</span></h1>
      <p class="hero-lead">От первого заказа в Китае до получения груза в Беларуси.</p>
      <p class="hero-sub">Твой пошаговый путеводитель по миру китайских покупок.</p>
      <div class="hero-cta">
        <button class="btn btn-gold" type="button" data-start>${icon('book')}Начать обучение</button>
        ${last ? `<a class="btn btn-ghost" href="#/${last.route || `lesson/${last.n}`}">Продолжить · Урок ${pad(last.n)}${icon('arrow')}</a>` : `<a class="btn btn-ghost" href="#/lesson/7">${icon('route')}Маршрут груза</a>`}
      </div>
      <div class="hero-meta"><div><b>${total}</b>уроков</div><div><b>${total}</b>памяток в PDF</div><div><b>10</b>этапов маршрута</div><div><b>${d}/${total}</b>ваш прогресс</div></div>
    </div>
    <span class="hero-scroll" aria-hidden="true"></span>
  </section>

  <section class="section" aria-labelledby="contTitle">
    <div class="continue reveal">
      <div class="continue-row"><div class="ring" style="--p:${Math.round((d / total) * 100)}"><span>${Math.round((d / total) * 100)}%</span></div>
        <div><p class="eyebrow">${last ? 'Продолжить обучение' : 'Начните с первого урока'}</p><h3 id="contTitle">Урок ${pad(cont.n)} · ${esc(cont.title)}</h3><p>${esc(cont.subtitle)}</p></div></div>
      <a class="btn btn-gold" href="#/${last && lastL ? last.route : `lesson/${cont.n}`}">${last ? 'Продолжить' : 'Начать'}${icon('arrow')}</a>
    </div>
  </section>

  <section class="section" aria-labelledby="progTitle" style="padding-top:0">
    <div class="section-head reveal"><p class="eyebrow">Программа</p><h2 id="progTitle">Восемь шагов к первой самостоятельной закупке</h2>
      <p>Каждый урок — отдельная глава: объяснение, пошаговые инструкции, примеры, предупреждения, интерактивные чек‑листы и памятка для скачивания.</p></div>
    <div class="lesson-grid">${LESSONS.map((l) => `<a class="lcard reveal" href="#/lesson/${l.n}" style="--accent:${l.accent}">
      <div class="lcard-img">${cover(l.cover.src, l.cover.alt, { sizes: '(min-width:1000px) 25vw, (min-width:560px) 50vw, 100vw' })}</div>
      <div class="lcard-body"><div class="lcard-top"><span class="lcard-num">УРОК ${pad(l.n)}</span>${badge(l.n)}</div><h3>${esc(l.title)}</h3><p>${esc(l.subtitle)}</p>
      <div class="lcard-meta"><span>${icon('clock', 'inl')} ${esc(l.duration)}</span></div></div></a>`).join('')}</div>
  </section>

  <section class="section" aria-labelledby="pathTitle" style="padding-top:0">
    <div class="section-head reveal"><p class="eyebrow">Весь процесс</p><h2 id="pathTitle">Путь вашего заказа</h2><p>Пройдите курс по порядку — каждый урок закрывает один участок пути.</p></div>
    <div class="journey reveal">${['Регистрация', 'Оплата', 'Выбор товара', 'Заказ', 'Китайский склад', 'Карго', 'Международная доставка', 'Москва', 'Беларусь', 'Получение'].map((x) => `<span>${x}</span>`).join('<i></i>')}</div>
  </section>

  <section class="section" aria-label="Интерактивная карта доставки" style="padding-top:0">
    <div class="delivery-map reveal" data-delivery-map></div>
  </section>

  <section class="section" aria-label="Часы и время на сайте" style="padding-top:0">
    <div class="timecard reveal" data-time-widget></div>
  </section>

  <section class="section" aria-labelledby="memoTitle" style="padding-top:0">
    <div class="section-head reveal"><p class="eyebrow">Памятки</p><h2 id="memoTitle">Шпаргалки к каждому уроку</h2><p>Откройте на сайте, скачайте в PDF или распечатайте.</p></div>
    <div class="memo-grid">${LESSONS.map((l) => `<a class="memo-link reveal" href="#/memo/${l.n}"><span class="memo-ico" style="color:${l.accent}">${pad(l.n)}</span><span><b>${esc(l.memo.title.join(' '))}</b><small>Памятка к уроку ${l.n}</small></span></a>`).join('')}</div>
  </section>
  <footer class="foot"><b>${esc(CONFIG.brand)}</b><br>Учебные материалы курса «${esc(CONFIG.courseName)}». Только для учеников курса.</footer>`;
  view.querySelector('[data-start]').addEventListener('click', openDrawer);
  $('#topbar').classList.add('on-hero');
  heroCleanup = mountHero(view.querySelector('.hero'));
  cleanup.push(() => { heroCleanup?.(); heroCleanup = null; });
  const dm = view.querySelector('[data-delivery-map]'); if (dm) cleanup.push(mountDeliveryMap(dm));
  const onS = () => $('#topbar').classList.toggle('on-hero', scrollY < 40);
  addEventListener('scroll', onS, { passive: true });
  cleanup.push(() => removeEventListener('scroll', onS));
}

/* ───────── Lessons index ───────── */
function lessonsView() {
  const d = store.doneCount();
  view.innerHTML = `<div class="page">
    <div class="section-head"><p class="eyebrow">Программа курса</p><h2>Содержание</h2><p>Пройдено ${d} из ${total} уроков. Прогресс сохраняется на этом устройстве.</p></div>
    <div class="lindex">${LESSONS.map((l) => `<a class="lrow reveal" href="#/lesson/${l.n}"><picture><source type="image/webp" srcset="/assets/img/covers/${l.cover.src}-720.webp"><img src="/assets/img/covers/${l.cover.src}.jpg" alt="" loading="lazy"></picture>
      <span><small>Урок ${pad(l.n)} · ${esc(l.duration)}</small><b>${esc(l.title)}</b><small>${esc(l.subtitle)}</small></span>${badge(l.n)}</a>`).join('')}</div>
    <div class="complete" style="margin-top:28px"><h3>Начать заново?</h3><p>Сбросит отметки уроков, чек‑листы и место, где вы остановились.</p><button type="button" class="btn btn-ghost btn-sm" data-reset>Сбросить прогресс</button></div>
  </div>`;
  view.querySelector('[data-reset]').addEventListener('click', () => {
    toast('Сбросить весь прогресс обучения?', [{ label: 'Сбросить', primary: true, fn: () => { store.reset(); route(); toast('Прогресс сброшен.'); } }, { label: 'Отмена' }], 'alert');
  });
  document.body.classList.add('has-side');
}

/* ───────── Lesson ───────── */
function lessonView(L, secId) {
  document.body.classList.add('has-side');
  store.visit(L.n);
  const prev = byN(L.n - 1), next = byN(L.n + 1);
  const done = store.isDone(L.n);
  view.innerHTML = `<article class="lesson" data-n="${L.n}" style="--accent:${L.accent}">
    <header class="lhero">
      <div class="lhero-cover">${cover(L.cover.src, L.cover.alt, { eager: true, sizes: '(min-width:1100px) 55vw, 100vw' })}</div>
      <div class="lhero-text">
        <nav class="crumbs" aria-label="Навигация"><a href="#/">Главная</a><span>/</span><a href="#/lessons">Уроки</a><span>/</span><span>Урок ${pad(L.n)}</span></nav>
        <h1><span class="num">${pad(L.n)}</span>${esc(L.title)}</h1>
        <p class="subtitle">${esc(L.subtitle)}</p>
        <div class="meta-row"><div>Урок<b>${pad(L.n)} из ${pad(total)}</b></div><div>Разделов<b>${L.sections.length}</b></div><div>Время<b>${esc(L.duration)}</b></div><div>Понадобится<b>${esc(L.need)}</b></div></div>
        <div class="lhero-actions"><a class="btn btn-ghost btn-sm" href="#/memo/${L.n}">${icon('doc')}Памятка</a><button type="button" class="btn btn-sm ${done ? 'btn-done' : 'btn-ghost'}" data-done>${icon('check')}${done ? 'Урок пройден' : 'Отметить пройденным'}</button></div>
      </div>
    </header>
    <div class="lesson-body"><div class="prose">
      <section class="vpanel" id="video" aria-label="Видеоурок и материалы">
        ${videoHtml(CONFIG.lessonVideos?.[L.n] || (CONFIG.videoChannelUrl ? { type: 'telegram', url: CONFIG.videoChannelUrl } : null), `Видеоурок ${pad(L.n)} · ${L.title}`, 'Видео к этому уроку появится здесь. Памятку можно скачать уже сейчас.')}
        <div class="vp-row">
          <a class="btn btn-gold" href="${esc(L.memo.pdf || `/assets/memos/memo-${pad(L.n)}.pdf`)}" download="CN-Logistics-pamyatka-urok-${pad(L.n)}.pdf" data-memo-dl>${icon('download')}Скачать памятку (PDF)</a>
          <a class="btn btn-ghost" href="#/memo/${L.n}">${icon('doc')}Открыть памятку</a>
        </div>
        ${L.apps?.length ? `<div class="vp-apps"><p class="eyebrow">${esc(L.appsTitle || 'Скачать приложение')}</p><div class="vp-row">${L.apps.map((a) => `<a class="btn btn-ghost app-btn" href="${esc(a.url)}" target="_blank" rel="noopener">${a.platform === 'ios' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 3c-1.2.1-2.6.8-3.4 1.8-.7.8-1.3 2.1-1.1 3.3 1.3.1 2.6-.7 3.4-1.7.8-.9 1.3-2.2 1.1-3.4zM19.5 16.6c-.6 1.3-.9 1.9-1.6 3-1 1.6-2.5 3.5-4.3 3.5-1.6 0-2-1-4.2-1s-2.6 1-4.2 1c-1.8 0-3.2-1.8-4.2-3.4C-1.6 15.4.6 8.6 4.3 8.5c1.7 0 2.8 1.1 4.2 1.1s2.3-1.1 4.3-1.1c1.5 0 3.1.8 4.2 2.2-3.7 2-3.1 7.3 2.5 5.9z"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3.5v17l9-8.5zM14.5 13.5l2.6 2.5-11 6.3zM14.5 10.5 6.1 1.7l11 6.3zM18.4 8.8l3 1.7c.8.5.8 1.6 0 2.1l-3 1.7-2.8-2.8z"/></svg>'}<span><small>${esc(a.store)}</small>${esc(a.label)}</span></a>`).join('')}</div></div>` : ''}
        ${L.linkGroups?.length ? `<div class="vp-apps"><p class="eyebrow">${esc(L.linkGroupsTitle || 'Полезные ссылки')}</p><div class="link-groups">${L.linkGroups.map((g) => `<div class="lg-card"><b>${esc(g.title)}</b>${g.note ? `<p class="lg-note">${fmt(g.note)}</p>` : ''}<div class="vp-row">${g.items.map((i) => `<a class="btn btn-ghost app-btn tg-link" href="${esc(i.url)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.5 4.3 2.9 11.5c-1.3.5-1.3 1.2-.2 1.5l4.8 1.5 1.8 5.6c.2.6.1.9.8.9.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.2-15c.3-1.3-.5-1.9-1.6-1.7zM8.3 14.2l9.8-6.2c.5-.3.9-.1.5.2l-8.1 7.3-.3 3.4z"/></svg><span><small>${esc(i.kind)}</small>${esc(i.label)}</span></a>`).join('')}</div></div>`).join('')}</div></div>` : ''}
      </section>
      <p class="intro">${fmt(L.intro)}</p>
      <nav class="toc" aria-label="Разделы урока"><p class="eyebrow">В этом уроке</p><ol>${L.sections.map((s) => `<li><a href="#/lesson/${L.n}/${s.id}">${esc(s.title)}</a></li>`).join('')}</ol></nav>
      ${L.sections.map((s, i) => `<section class="lsec ${s.big ? 'big' : ''}" id="sec-${s.id}" data-sec="${s.id}" aria-labelledby="h-${s.id}">
        <div class="lsec-head"><span class="lsec-num">${pad(i + 1)}</span><h2 id="h-${s.id}">${esc(s.title)}</h2></div>
        ${s.blocks.map((b) => renderBlock(b, L)).join('')}</section>`).join('')}
      <section class="summary" data-glyph="${esc(L.glyph)}" aria-labelledby="sumT"><p class="eyebrow">Итог урока</p><h2 id="sumT">Главное за ${esc(L.duration.replace('≈ ', ''))}</h2><ol>${L.summary.map((x) => `<li><span>${fmt(x)}</span></li>`).join('')}</ol></section>
      <div class="memo-cta"><span class="memo-ico" style="color:${L.accent}">${pad(L.n)}</span><div><h3>Памятка к уроку</h3><p>Короткая шпаргалка: откройте, скачайте в PDF или распечатайте.</p></div>
        <div class="acts"><a class="btn btn-ghost btn-sm" href="#/memo/${L.n}">${icon('doc')}Открыть памятку</a><a class="btn btn-ghost btn-sm" href="/assets/memos/memo-${pad(L.n)}.pdf" download>${icon('download')}Скачать PDF</a></div></div>
      <div class="complete ${done ? 'is-done' : ''}"><h3>${done ? 'Урок пройден' : 'Разобрались с уроком?'}</h3><p>${done ? 'Отметка сохранена. Можно переходить к следующему уроку.' : 'Отметьте урок, чтобы видеть прогресс обучения.'}</p>
        <button type="button" class="btn ${done ? 'btn-ghost' : 'btn-gold'}" data-done>${icon('check')}${done ? 'Снять отметку' : 'Отметить урок пройденным'}</button></div>
      <nav class="pager" aria-label="Соседние уроки">${prev ? `<a href="#/lesson/${prev.n}"><small>← Урок ${pad(prev.n)}</small><b>${esc(prev.title)}</b></a>` : ''}${next ? `<a class="next" href="#/lesson/${next.n}"><small>Урок ${pad(next.n)} →</small><b>${esc(next.title)}</b></a>` : `<a class="next" href="#/lessons"><small>Курс →</small><b>Содержание</b></a>`}</nav>
    </div></div></article>`;

  view.querySelectorAll('[data-done]').forEach((b) => b.addEventListener('click', () => {
    const was = store.isDone(L.n);
    store.setDone(L.n, !was);
    if (!was) toast(next ? `<b>Урок ${L.n} пройден!</b> Следующий: ${esc(next.title)}.` : '<b>Все уроки пройдены!</b> Поздравляем!', next ? [{ label: 'Дальше', primary: true, fn: () => (location.hash = `#/lesson/${next.n}`) }] : [], 'check', 6000);
    const y = scrollY; lastPathKey = ''; route(); scrollTo(0, y);
  }));
  cleanup.push(mountBlocks(view, L, LESSONS));

  // Прогресс чтения, подсветка раздела, «продолжить с места»
  const bar = $('#readProgress span');
  const secs = [...view.querySelectorAll('.lsec')];
  let curSec = '';
  let saveT = 0;
  const onScroll = () => {
    const h = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${h > 0 ? Math.min(1, scrollY / h) : 0})`;
    let id = '';
    for (const s of secs) if (s.getBoundingClientRect().top < innerHeight * 0.35) id = s.dataset.sec;
    if (id !== curSec) {
      curSec = id;
      document.querySelectorAll('.side-sub a[data-sec]').forEach((a) => a.classList.toggle('cur', a.dataset.sec === id));
    }
    clearTimeout(saveT);
    saveT = setTimeout(() => store.setLast({ n: L.n, route: `lesson/${L.n}${curSec ? '/' + curSec : ''}`, sec: curSec }), 400);
  };
  addEventListener('scroll', onScroll, { passive: true });
  cleanup.push(() => { removeEventListener('scroll', onScroll); bar.style.transform = 'scaleX(0)'; clearTimeout(saveT); });
  store.setLast({ n: L.n, route: `lesson/${L.n}${secId ? '/' + secId : ''}` });
  if (secId) requestAnimationFrame(() => scrollToSection(secId, true)); else onScroll();
}

function scrollToSection(id, instant) {
  if (!id) { scrollTo({ top: 0, behavior: reduceMotion() || instant ? 'auto' : 'smooth' }); return; }
  const el = document.getElementById(`sec-${id}`);
  if (el) el.scrollIntoView({ behavior: reduceMotion() || instant ? 'auto' : 'smooth', block: 'start' });
}

/* ───────── Memo ───────── */
export function memoHtml(L) {
  const M = L.memo;
  return `<article class="memo-doc" data-n="${L.n}" style="--ma:${L.accent}">
    <header class="mh">
      <div class="mh-glyph" aria-hidden="true">${esc(L.glyph)}</div>
      <div class="mh-stamp" aria-hidden="true">中<br>国</div>
      <div class="mh-brand"><i>CN</i><span>${esc(CONFIG.brand)}</span></div>
      <p class="mh-eyebrow">Памятка к уроку ${L.n}</p>
      <h1>${esc(M.title[0])}<span>${esc(M.title[1])}</span></h1>
      <p class="mh-lead">${fmt(M.lead)}</p>
      <div class="mh-meta">${M.meta.map(([k, v]) => `<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('')}</div>
    </header>
    ${M.links?.length ? `<div class="mlinks"><small>Ссылки</small>${M.links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}<em>${esc(l.url.replace(/^https?:\/\//, ''))}</em></a>`).join('')}</div>` : ''}
    <div class="mb">${M.steps.map((s, i) => `<section class="mstep"><div class="mstep-n"><small>ШАГ</small><b>${pad(i + 1)}</b></div><div>
      <h2>${fmt(s.title)}${s.sub ? ` <em>· ${fmt(s.sub)}</em>` : ''}</h2>
      ${s.lead ? `<p class="mlead">${fmt(s.lead)}</p>` : ''}
      ${s.feature ? `<div class="mfeature"><small>${esc(s.feature.label)}</small><b>${esc(s.feature.value)}</b>${s.feature.note ? `<span>${fmt(s.feature.note)}</span>` : ''}</div>` : ''}
      ${s.path ? `<div class="mpath">Путь:${s.path.map((p) => `<span>${esc(p)}</span>`).join('<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>')}</div>` : ''}
      ${(s.pre || []).map((b) => `<div class="mblock ${b.kind || ''}">${b.title ? `<b>${fmt(b.title)}</b>` : ''}${b.text ? `<p>${fmt(b.text)}</p>` : ''}${b.list ? `<ul>${b.list.map((x) => `<li>${fmt(x)}</li>`).join('')}</ul>` : ''}${b.code ? `<code>${esc(b.code)}</code>` : ''}</div>`).join('')}
      ${s.items?.length ? `<ol class="mrows">${s.items.map((it, k) => `<li><i>${k + 1}</i><span>${fmt(it)}</span></li>`).join('')}</ol>` : ''}
      ${(s.blocks || []).map((b) => `<div class="mblock ${b.kind || ''}">${b.title ? `<b>${fmt(b.title)}</b>` : ''}${b.text ? `<p>${fmt(b.text)}</p>` : ''}${b.list ? `<ul>${b.list.map((x) => `<li>${fmt(x)}</li>`).join('')}</ul>` : ''}${b.code ? `<code>${esc(b.code)}</code>` : ''}</div>`).join('')}
      ${s.example ? `<div class="mex"><b>Пример</b><span>${fmt(s.example)}</span></div>` : ''}
      ${s.warn ? `<div class="mwarn"><b>Внимание</b><span>${fmt(s.warn)}</span></div>` : ''}
      ${s.tip ? `<div class="mtip"><i><svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/></svg></i><span>${fmt(s.tip)}</span></div>` : ''}
      ${s.result ? `<div class="mres"><b>✓ Результат</b><span>${fmt(s.result)}</span></div>` : ''}
    </div></section>`).join('')}</div>
    ${M.result ? `<section class="mfinal"><small>РЕЗУЛЬТАТ УРОКА</small><p>${fmt(M.result)}</p>${M.next ? `<div class="mnext"><span>Следующий урок</span><b>${fmt(M.next)}</b></div>` : ''}</section>` : ''}
    <aside class="mimp"><div><small>ВАЖНО</small><p>${fmt(M.important)}</p></div><span class="ring-ico"><svg viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-11.8 7L4 20l1.2-4.3A8 8 0 1 1 21 12z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/></svg></span></aside>
    <footer class="mf"><b>${esc(CONFIG.courseName)} · Урок ${L.n}</b><span>${esc(M.footer)}</span></footer>
  </article>`;
}

function memoView(L, printMode) {
  document.body.classList.add('has-side');
  const pdf = L.memo.pdf || `/assets/memos/memo-${pad(L.n)}.pdf`;
  view.innerHTML = `<div class="memo-page">
    <div class="memo-toolbar no-print">
      <a class="btn btn-ghost" href="#/lesson/${L.n}">${icon('arrowL')}К уроку</a>
      <div class="grp"><a class="btn btn-gold" href="${esc(pdf)}" download="CN-Logistics-pamyatka-urok-${pad(L.n)}.pdf">${icon('download')}PDF</a><button class="btn btn-ghost" type="button" data-print>${icon('print')}Печать</button></div>
    </div>
    ${memoHtml(L)}
    ${L.memo.original ? `<div class="memo-orig no-print"><h3>${esc(L.memo.original.label)}</h3><p>Исходный файл памятки, предоставленный автором курса.</p>
      <a href="/assets/img/covers/${L.memo.original.src}.jpg" target="_blank" rel="noopener"><picture><source type="image/webp" srcset="/assets/img/covers/${L.memo.original.src}-720.webp 720w, /assets/img/covers/${L.memo.original.src}.webp 1254w" sizes="420px"><img src="/assets/img/covers/${L.memo.original.src}.jpg" alt="${esc(L.memo.original.label)}" loading="lazy"></picture></a>
      <p style="margin-top:10px"><a class="btn btn-ghost btn-sm" href="/assets/img/covers/${L.memo.original.src}.jpg" download>${icon('download')}Скачать оригинал</a></p></div>` : ''}
    <nav class="pager no-print">${byN(L.n - 1) ? `<a href="#/memo/${L.n - 1}"><small>← Памятка ${L.n - 1}</small><b>${esc(byN(L.n - 1).title)}</b></a>` : ''}${byN(L.n + 1) ? `<a class="next" href="#/memo/${L.n + 1}"><small>Памятка ${L.n + 1} →</small><b>${esc(byN(L.n + 1).title)}</b></a>` : ''}</nav>
  </div>`;
  view.querySelector('[data-print]').addEventListener('click', () => window.print());
  if (printMode) document.documentElement.classList.add('print-mode');
}

/* ───────── Search ───────── */
let INDEX = null;
const norm = (s) => s.toLowerCase().replace(/ё/g, 'е');
function buildIndex() {
  INDEX = [];
  const blockText = (b, L) => {
    const parts = [];
    for (const k of ['html', 'text', 'title', 'extra', 'q']) if (typeof b[k] === 'string') parts.push(b[k]);
    for (const it of b.items || []) parts.push(typeof it === 'string' ? it : Object.values(it).filter((v) => typeof v === 'string').join(' '));
    for (const r of b.rows || []) parts.push(r.join(' '));
    if (b.t === 'route') for (const s of L.route.stages) parts.push(`${s.title}. ${s.place}. ${s.text} ${s.you}`);
    if (b.t === 'waybill') for (const f of L.waybill.fields) parts.push(`${f.label}. ${f.hint}`);
    return parts.map(plain).join(' ');
  };
  for (const L of LESSONS) {
    INDEX.push({ L, sec: null, title: `${L.title} — ${L.subtitle}`, text: plain(L.intro + ' ' + L.summary.join(' ')) });
    for (const s of L.sections) INDEX.push({ L, sec: s, title: s.title, text: s.blocks.map((b) => blockText(b, L)).join(' ') });
    INDEX.push({ L, sec: 'memo', title: `Памятка: ${L.memo.title.join(' ')}`, text: plain([L.memo.lead, ...L.memo.steps.flatMap((s) => [s.title, s.lead || '', s.feature?.value || '', ...(s.items || []), ...[...(s.pre || []), ...(s.blocks || [])].flatMap((b) => [b.title || '', b.text || '', b.code || '', ...(b.list || [])]), s.example || '', s.warn || '', s.tip || '', s.result || '']), L.memo.result || '', L.memo.important].join(' ')) });
  }
}
function search(q) {
  if (!INDEX) buildIndex();
  const words = norm(q).split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return [];
  const res = [];
  for (const it of INDEX) {
    const T = norm(it.title), X = norm(it.text);
    let score = 0, ok = true;
    for (const w of words) {
      const inT = T.includes(w), inX = X.includes(w);
      if (!inT && !inX) { ok = false; break; }
      score += (inT ? 6 : 0) + (inX ? 1 + Math.min(4, X.split(w).length - 1) : 0);
    }
    if (ok) res.push({ ...it, score, words });
  }
  return res.sort((a, b) => b.score - a.score).slice(0, 30);
}
function snippet(text, words) {
  const X = norm(text);
  let i = -1; for (const w of words) { i = X.indexOf(w); if (i >= 0) break; }
  const start = Math.max(0, i - 70), end = Math.min(text.length, (i < 0 ? 0 : i) + 150);
  let s = esc((start ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : ''));
  for (const w of words) s = s.replace(new RegExp(`(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/е/g, '[её]')})`, 'gi'), '<mark>$1</mark>');
  return s;
}
function searchView(q) {
  document.body.classList.add('has-side');
  view.innerHTML = `<div class="page"><div class="prose">
    <div class="section-head"><p class="eyebrow">Поиск</p><h2>Поиск по материалам курса</h2></div>
    <form class="search-box" role="search" onsubmit="return false">${icon('search')}<input type="search" id="q" placeholder="Например: адрес склада, накладная, размер…" value="${esc(q)}" aria-label="Поисковый запрос" autocomplete="off" enterkeyhint="search"></form>
    <div id="sr"></div></div></div>`;
  const input = $('#q'), out = $('#sr');
  const run = () => {
    const v = input.value.trim();
    history.replaceState(null, '', `#/search${v ? '?q=' + encodeURIComponent(v) : ''}`);
    if (v.length < 2) {
      out.innerHTML = `<p class="muted">Популярные запросы:</p><div class="chips">${['адрес склада', 'клиентский код', 'видео склада', 'размер', 'накладная', 'консолидация', 'кошелёк', 'отзывы', 'повреждение'].map((c) => `<button type="button">${c}</button>`).join('')}</div>`;
      return;
    }
    const r = search(v);
    out.innerHTML = r.length ? `<p class="muted">Найдено: ${r.length}</p><ul class="sr">${r.map((it) => {
      const href = it.sec === 'memo' ? `#/memo/${it.L.n}` : it.sec ? `#/lesson/${it.L.n}/${it.sec.id}` : `#/lesson/${it.L.n}`;
      return `<li><a href="${href}"><small>Урок ${pad(it.L.n)} · ${esc(it.L.title)}</small><b>${esc(it.title)}</b><p>${snippet(it.text, it.words)}</p></a></li>`;
    }).join('')}</ul>` : `<div class="empty">Ничего не найдено по запросу «${esc(v)}». Попробуйте другое слово.</div>`;
  };
  let t = 0;
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 120); });
  out.addEventListener('click', (e) => { const b = e.target.closest('.chips button'); if (b) { input.value = b.textContent; run(); } });
  run();
  if (matchMedia('(hover:hover)').matches) input.focus();
}

/* ───────── To top ───────── */
const toTop = $('#toTop');
addEventListener('scroll', () => toTop.classList.toggle('show', scrollY > 700), { passive: true });
toTop.addEventListener('click', () => scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' }));

/* ───────── Аккаунт и сессия ─────────
   Серверная проверка: /api/me сверяет в базе статус и срок доступа и выдаёт
   свежий короткий токен. Вызывается при открытии и каждые 5 минут. */
let ME = null, meAt = 0;
async function checkSession() {
  meAt = Date.now();
  try {
    const res = await fetch('/api/me', { credentials: 'same-origin', cache: 'no-store' });
    if (res.status === 404) return; // локальный предпросмотр без сервера
    const d = await res.json().catch(() => ({}));
    if (res.status === 401) { location.replace('/login/?next=' + encodeURIComponent(location.pathname + location.hash)); return; }
    if (res.status === 403) { location.replace('/login/?reason=' + (d.error || 'blocked')); return; }
    if (!d.ok) return;
    ME = d.user; renderProfile();
    if (ME.state === 'expired') location.replace('/account/?expired=1');
  } catch { /* нет сети — попробуем позже */ }
}
setInterval(checkSession, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - meAt > 4 * 60 * 1000) checkSession(); });

/* ───────── Настройки: профиль, тема, музыка ───────── */
const THEMES = [
  // Премиум — новые оформления (меняют весь интерфейс)
  { id: 'premium', group: 'premium', name: 'Premium Dark', sub: 'тёмно‑синий · золото', c: ['#070b18', '#d4b071', '#f4f0e8', '#182a52'], desc: 'Премиальный тёмно‑синий с тёплым золотом и глубокими тенями.' },
  { id: 'chinamodern', group: 'premium', name: 'China Modern', sub: 'красный · золото', c: ['#140709', '#e0b45e', '#fbf0e6', '#781622'], desc: 'Современный китайский стиль — сдержанные красно‑золотые детали без перегруза.' },
  { id: 'minimal', group: 'premium', name: 'Minimal Light', sub: 'светлый · минимализм', c: ['#f4f5f7', '#3f4a5e', '#1a1f29', '#e7eaee'], desc: 'Чистый светлый интерфейс, аккуратная типографика и нейтральные акценты.' },
  { id: 'future', group: 'premium', name: 'Future Logistics', sub: 'стекло · свечения', c: ['#070a16', '#54cfe0', '#eef4ff', '#15306a'], desc: 'Технологичный стиль: стеклянные поверхности и мягкие бирюзово‑фиолетовые свечения.' },
  // 3D-сцены главного экрана — Three.js загружается только при выборе этих тем.
  { id: 'shanghai', group: '3d', name: 'Shanghai 3D', sub: 'ночной порт · мегаполис', c: ['#071522', '#d5a66b', '#eaf3f7', '#174c60'], desc: 'Объёмная ночная панорама Шанхая, порт, вода и контейнерный грузовик.' },
  { id: 'alpine', group: '3d', name: 'Alpine 3D', sub: 'Альпы · снег · грузовик', c: ['#0b1820', '#d9c39b', '#eef4f5', '#536d78'], desc: 'Объёмная горная дорога в Альпах, хвойный лес, снегопад и грузовик.' },
  { id: 'midnight', name: 'Midnight Gold', sub: 'синий · золото', c: ['#070a12', '#c9a96a', '#f2eee6', '#13254a'], desc: 'Тёмно‑синий фон и тёплое золото — спокойное оформление по умолчанию.' },
  { id: 'ivory', name: 'Ivory', sub: 'крем · шампань', c: ['#f6f1e7', '#b08a45', '#211b12', '#e6dac4'], desc: 'Светлая кремовая тема с шампанским золотом — легче читать при дневном свете.' },
  { id: 'burgundy', name: 'Burgundy', sub: 'бордо · золото', c: ['#0d0507', '#cfa767', '#f6ece6', '#5c1424'], desc: 'Глубокий бордовый фон с тёплым золотом — камерно и дорого.' },
  { id: 'graphite', name: 'Graphite', sub: 'графит · серебро', c: ['#0e0f11', '#c9ced6', '#f3f4f6', '#2a2c30'], desc: 'Строгий графит и серебро, без цветных акцентов — максимально нейтрально.' },
  // Атмосферные темы — с анимированным фоном (/shared/fx.css, /shared/fx.js)
  { id: 'chinese', fx: true, name: 'Chinese Style', sub: 'фонарики · фейерверки', c: ['#13070a', '#e4b35a', '#fdf3e4', '#a3161f'], desc: 'Красно‑золотая атмосфера, мягкие золотые искры и свет фонарей.' },
  { id: 'newyear', fx: true, name: 'New Year', sub: 'снег · огни', c: ['#06121f', '#ebc57c', '#f4f8fd', '#1d4a70'], desc: 'Холодные синие тона, падающий снег и праздничное свечение.' },
  { id: 'cosmic', fx: true, name: 'Cosmic', sub: 'туманности · метеоры', c: ['#05040d', '#b9a6ff', '#f2f0ff', '#3c1b62'], desc: 'Глубокий космос: туманности, звёзды и фиолетовые переливы.' },
  { id: 'aurora', fx: true, name: 'Northern Lights', sub: 'северное сияние', c: ['#031216', '#62e6c2', '#effdfa', '#0b4c50'], desc: 'Тёмный север и плавные зелёно‑бирюзовые ленты сияния.' },
  { id: 'sakura', fx: true, name: 'Sakura', sub: 'лепестки · сад', c: ['#fbf3f4', '#b2546e', '#2b1a20', '#f2c3cf'], desc: 'Светлая восточная тема, розовый сад и падающие лепестки сакуры.' },
  { id: 'cyber', fx: true, name: 'Cyber China', sub: 'неон · технологии', c: ['#05060d', '#22e3f5', '#eef7ff', '#ff3d93'], desc: 'Технологичная сетка и неоновые бирюзово‑розовые акценты.' },
];
// Миниатюра настоящего интерфейса: наследует реальные переменные темы через data-theme —
// цвета всегда совпадают с темами из themes.css, дублировать их не нужно.
function themeMini(id, size = 'sm') {
  return `<span class="tmini tmini-${size}" data-theme="${id}" aria-hidden="true">
    <span class="tmini-fx"></span>
    <span class="tmini-bar"><span class="tmini-mk">CN</span><span class="tmini-dots"><i></i><i></i><i></i></span></span>
    <span class="tmini-body">
      <span class="tmini-tile"><span class="tmini-th"></span><span class="tmini-tx"><s></s><s></s></span></span>
      <span class="tmini-row"><span class="tmini-btn"></span><span class="tmini-btn ghost"></span></span>
    </span>
  </span>`;
}
const settings = $('#settings');
const curTheme = () => document.documentElement.getAttribute('data-theme') || 'midnight';
let themeFlashEl = null, themeAnimT = 0;
function flashTheme() {
  if (reduceMotion()) return;
  if (!themeFlashEl) { themeFlashEl = document.createElement('div'); themeFlashEl.id = 'themeFlash'; themeFlashEl.setAttribute('aria-hidden', 'true'); document.body.appendChild(themeFlashEl); }
  themeFlashEl.classList.remove('run'); void themeFlashEl.offsetWidth; themeFlashEl.classList.add('run');
  document.documentElement.classList.add('theme-anim');
  clearTimeout(themeAnimT); themeAnimT = setTimeout(() => document.documentElement.classList.remove('theme-anim'), 500);
}
function setTheme(id) {
  const changed = curTheme() !== id;
  document.documentElement.setAttribute('data-theme', id);
  try { localStorage.setItem('cn-theme', id); } catch {}
  const meta = document.querySelector('meta[name=theme-color]'); const t = THEMES.find((x) => x.id === id); if (meta && t) meta.content = t.c[0];
  if (changed) flashTheme();
  renderThemes();
  // Если пользователь меняет тему на главной, пересоздаём сцену: mountHero
  // выбирает 3D-модуль по текущему data-theme.
  const heroRoot = document.querySelector('.hero');
  if (heroRoot) {
    heroCleanup?.();
    heroCleanup = mountHero(heroRoot);
  }
}
function renderThemes() {
  const cur = curTheme();
  const card = (t) => `<div class="theme-wrap">
    <button type="button" class="theme-card${t.fx ? ' fx' : ''}" role="radio" aria-checked="${cur === t.id}" data-theme-id="${t.id}">
      ${themeMini(t.id, 'sm')}
      <b>${t.name}</b><small>${t.sub}</small></button>
    <button type="button" class="tc-zoom" data-zoom-theme="${t.id}" aria-label="Увеличить предпросмотр: ${t.name}"><svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4-4M10.5 7.5v6M7.5 10.5h6"/></svg></button>
  </div>`;
  const premium = THEMES.filter((t) => t.group === 'premium');
  const threeD = THEMES.filter((t) => t.group === '3d');
  const atmo = THEMES.filter((t) => t.fx && t.group !== 'premium');
  const classic = THEMES.filter((t) => !t.fx && t.group !== 'premium' && t.group !== '3d');
  $('#themes').innerHTML = `<p class="themes-group">Премиум · новые</p>${premium.map(card).join('')}<p class="themes-group">3D-сцены · главный экран</p>${threeD.map(card).join('')}<p class="themes-group">Атмосферные · с анимацией</p>${atmo.map(card).join('')}<p class="themes-group">Классические</p>${classic.map(card).join('')}`;
  const sw = $('#fxEnabled'); if (sw) sw.checked = !window.CNFX || window.CNFX.enabled();
}
$('#fxEnabled')?.addEventListener('change', (e) => window.CNFX?.set(e.target.checked));
$('#themes').addEventListener('click', (e) => {
  const z = e.target.closest('[data-zoom-theme]'); if (z) { openThemePreview(z.dataset.zoomTheme); return; }
  const b = e.target.closest('[data-theme-id]'); if (b) setTheme(b.dataset.themeId);
});

/* ───────── Большой предпросмотр темы ─────────
   Показывает крупный образец интерфейса темы. Пока пользователь только смотрит,
   его настоящая тема не меняется — применяется лишь по кнопке «Применить». */
let prevDlg = null, prevId = null;
function buildThemePreview() {
  prevDlg = document.createElement('div');
  prevDlg.className = 'drawer tprev';
  prevDlg.id = 'themePrev';
  prevDlg.setAttribute('role', 'dialog');
  prevDlg.setAttribute('aria-modal', 'true');
  prevDlg.setAttribute('aria-label', 'Предпросмотр темы');
  prevDlg.hidden = true;
  prevDlg.innerHTML = `<div class="drawer-backdrop" data-close></div>
    <div class="tprev-panel">
      <button class="icon-btn tprev-x" type="button" data-close aria-label="Закрыть"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      <div class="tprev-stage" id="tprevStage"></div>
      <div class="tprev-info"><h3 id="tprevName"></h3><p id="tprevDesc"></p>
        <p class="tprev-fx" id="tprevFx" hidden><svg viewBox="0 0 24 24"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/></svg><span>Эта тема добавляет живой анимированный фон. Отключить можно переключателем «Анимации темы».</span></p></div>
      <div class="tprev-nav">
        <button class="icon-btn" type="button" data-prev aria-label="Предыдущая тема"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>
        <button class="btn btn-gold tprev-apply" type="button" data-apply></button>
        <button class="icon-btn" type="button" data-next aria-label="Следующая тема"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>
      </div>
    </div>`;
  document.body.appendChild(prevDlg);
  prevDlg.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) return closeThemePreview();
    if (e.target.closest('[data-prev]')) return stepThemePreview(-1);
    if (e.target.closest('[data-next]')) return stepThemePreview(1);
    if (e.target.closest('[data-apply]')) { setTheme(prevId); closeThemePreview(); toast('Тема применена.', [], 'check'); }
  });
}
function fillThemePreview() {
  const t = THEMES.find((x) => x.id === prevId);
  $('#tprevStage').innerHTML = themeMini(t.id, 'lg');
  $('#tprevName').textContent = t.name;
  $('#tprevDesc').textContent = t.desc;
  $('#tprevFx').hidden = !t.fx;
  const applied = curTheme() === t.id;
  const apply = prevDlg.querySelector('[data-apply]');
  apply.textContent = applied ? 'Эта тема уже выбрана' : 'Применить эту тему';
  apply.disabled = applied;
}
function openThemePreview(id) {
  if (!prevDlg) buildThemePreview();
  prevId = id; fillThemePreview();
  prevDlg.hidden = false; document.body.style.overflow = 'hidden';
  prevDlg.querySelector('.tprev-x').focus();
}
function stepThemePreview(dir) {
  const i = THEMES.findIndex((x) => x.id === prevId);
  prevId = THEMES[(i + dir + THEMES.length) % THEMES.length].id;
  fillThemePreview();
}
function closeThemePreview() {
  if (!prevDlg || prevDlg.hidden) return;
  prevDlg.hidden = true;
  if (settings.hidden) document.body.style.overflow = '';
}
document.addEventListener('keydown', (e) => {
  if (prevDlg && !prevDlg.hidden) {
    if (e.key === 'Escape') { e.stopPropagation(); closeThemePreview(); }
    if (e.key === 'ArrowLeft') stepThemePreview(-1);
    if (e.key === 'ArrowRight') stepThemePreview(1);
  }
});
function renderProfile() {
  const el = $('#profile');
  if (!ME) { el.innerHTML = '<span class="muted">Локальный предпросмотр: вход не выполнен.</span>'; return; }
  const until = ME.accessUntil ? new Date(ME.accessUntil).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }) : 'бессрочно';
  el.innerHTML = `<b>${esc(ME.name)}</b><small>${esc(ME.email)}</small><span class="badge ${ME.state === 'active' ? 'done' : 'progress'}">Доступ ${ME.state === 'active' ? 'активен' : 'истёк'} · до ${esc(until)}</span>`;
}
/* Личные пометки интерфейса (экскурсия пройдена и т.п.) — хранятся в аккаунте, не влияют на доступ */
async function saveFlag(key, value) {
  if (ME) ME.flags = { ...(ME.flags || {}), [key]: value };
  try { await fetch('/api/flag', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, value }) }); } catch {}
}
const onboarding = createOnboarding({ getMe: () => ME, saveFlag, openSettings: () => openSettings(), closeSettings: () => closeSettings() });
document.addEventListener('click', (e) => { if (e.target.closest('[data-start-tour]')) { closeSettings(); setTimeout(() => onboarding.startTour(), 260); } });

let lastFocusSet = null;
function openSettings() { closeDrawer(); lastFocusSet = document.activeElement; renderThemes(); renderProfile(); settings.hidden = false; document.body.style.overflow = 'hidden'; settings.querySelector('.drawer-head [data-close]').focus(); }
function closeSettings() { if (settings.hidden) return; settings.hidden = true; document.body.style.overflow = ''; lastFocusSet?.focus?.({ preventScroll: true }); }
['settingsBtnTop', 'settingsBtnBottom'].forEach((id) => document.getElementById(id)?.addEventListener('click', openSettings));
document.addEventListener('click', (e) => { if (e.target.closest('[data-open-settings]')) openSettings(); });
settings.addEventListener('click', (e) => { if (e.target.closest('[data-close]') || e.target.closest('a')) closeSettings(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSettings(); });
$('#logoutBtn').addEventListener('click', async () => {
  try { await fetch('/api/logout', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' }); } catch {}
  location.replace('/login/?reason=logout');
});

/* ───────── Обновления сайта ─────────
   Встроенные записи — content/updates.js, дополнительные — из админ-панели (/api/updates).
   Уведомление показывается один раз для каждой новой версии (localStorage cn-seen-update). */
const updDlg = $('#updatesDlg');
let RELEASES = [...UPDATES];
const verCmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
const sortRel = (list) => list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || verCmp(b.version, a.version));
const seenGet = () => { try { return localStorage.getItem('cn-seen-update'); } catch { return null; } };
const seenSet = (v) => { try { localStorage.setItem('cn-seen-update', v); } catch {} };
function openUpdates() {
  const latest = RELEASES[0];
  if (latest) seenSet(latest.version);
  $('#updatesBody').innerHTML = RELEASES.length ? RELEASES.slice(0, 8).map((r, i) => `<article class="upd${i === 0 ? ' latest' : ''}">
    <div class="upd-h"><span class="upd-v">v${esc(r.version)}</span><time>${esc((r.date || '').split('-').reverse().join('.'))}</time>${i === 0 ? '<span class="badge done">Новое</span>' : ''}</div>
    ${r.title ? `<h3>${esc(r.title)}</h3>` : ''}<ul>${(r.items || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></article>`).join('') : '<p class="muted">Пока нет записей.</p>';
  closeSettings(); closeDrawer();
  updDlg.hidden = false; document.body.style.overflow = 'hidden';
  updDlg.querySelector('.drawer-head [data-close]').focus();
}
function closeUpdates() { if (updDlg.hidden) return; updDlg.hidden = true; document.body.style.overflow = ''; }
updDlg.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeUpdates(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeUpdates(); });
document.addEventListener('click', (e) => { if (e.target.closest('[data-open-updates]')) openUpdates(); });
async function checkUpdates() {
  try {
    const res = await fetch('/api/updates', { credentials: 'same-origin', cache: 'no-store' });
    if (res.ok) { const d = await res.json(); const have = new Set(RELEASES.map((r) => r.version)); for (const r of d.releases || []) if (!have.has(r.version)) RELEASES.push(r); }
  } catch {}
  sortRel(RELEASES);
  const latest = RELEASES[0];
  if (!latest) return;
  const seen = seenGet();
  // Новый ученик (ещё не пользовался сайтом) — без уведомления, сразу считаем версию просмотренной
  const st = store.get();
  const returning = st.prompted || Object.keys(st.visited || {}).length || st.last;
  if (!seen && !returning) { seenSet(latest.version); return; }
  if (seen === latest.version) return;
  try { if (sessionStorage.getItem('cn-upd-shown') === latest.version) return; sessionStorage.setItem('cn-upd-shown', latest.version); } catch {}
  let tries = 0;
  const show = () => {
    if (!toastEl.hidden && tries++ < 10) { setTimeout(show, 3000); return; }
    toast(`<b>Сайт обновлён!</b> Посмотрите, что нового${latest.title ? ` — ${esc(latest.title)}` : ''}.`, [
      { label: 'Посмотреть обновления', primary: true, fn: openUpdates },
      { label: 'Позже', fn: () => seenSet(latest.version) },
    ], 'info', 20000);
  };
  setTimeout(show, 1200);
}

/* ───────── Init ───────── */
if (reduceMotion()) document.documentElement.classList.add('reduce-motion');
startTimekeeper();
mountTimeWidgets(settings); // блок в настройках — постоянный
updateProgress();
route();
checkSession().then(() => { checkUpdates(); onboarding.maybeWelcome(); });
const music = initMusic({ toast, toastBusy: () => !toastEl.hidden });
const musicSw = $('#musicEnabled');
music.onChange(({ disabled }) => { musicSw.checked = !disabled; });
musicSw.addEventListener('change', () => (musicSw.checked ? music.play() : music.disable()));
$('#openMusic').addEventListener('click', () => { closeSettings(); music.open(); });
// Продолжить с последнего места (только при открытии главной без конкретного адреса)
if (!location.hash && store.get().last && store.get().last.at > Date.now() - 1000 * 60 * 60 * 24 * 60) {
  const l = store.get().last; const L = byN(l.n);
  if (L) setTimeout(() => toast(`Продолжить с места, где вы остановились? <b>Урок ${pad(L.n)} · ${esc(L.title)}</b>`, [{ label: 'Продолжить', primary: true, fn: () => (location.hash = `#/${l.route}`) }, { label: 'Позже' }], 'book', 10000), 900);
}

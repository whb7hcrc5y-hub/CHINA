// Первое знакомство с платформой: короткая приветственная анимация, предложение
// пройти экскурсию и пошаговая интерактивная экскурсия поверх реального интерфейса.
//
// Запускается автоматически ТОЛЬКО после первой активации кода (флаг cn-welcome,
// который ставит страница входа при регистрации). Состояние «экскурсия пройдена»
// хранится в аккаунте (сервер, /api/flag) и дублируется в localStorage на случай
// офлайна/локального предпросмотра. Обновление сайта это состояние не сбрасывает.
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const isMobile = () => matchMedia('(max-width: 759px)').matches;
const LS = 'cn-tour-done';
const lsGet = () => { try { return localStorage.getItem(LS) === 'done'; } catch { return false; } };
const lsSet = () => { try { localStorage.setItem(LS, 'done'); } catch {} };

export function createOnboarding(opts = {}) {
  const { getMe = () => null, saveFlag = async () => {}, openSettings = () => {}, closeSettings = () => {} } = opts;
  const tourDone = () => getMe()?.flags?.tour === 'done' || lsGet();
  const markDone = () => { lsSet(); saveFlag('tour', 'done'); };

  /* ─── Приветственная анимация + предложение экскурсии ─── */
  function maybeWelcome() {
    let flag = null;
    try { flag = sessionStorage.getItem('cn-welcome'); sessionStorage.removeItem('cn-welcome'); } catch {}
    if (!flag) return;            // обычный вход — ничего не показываем
    if (tourDone()) return;       // подстраховка: экскурсия уже пройдена
    playWelcome();
  }

  function playWelcome() {
    const ov = el('div', 'cn-welcome');
    ov.innerHTML = `<div class="cnw-glow" aria-hidden="true"></div>
      <div class="cnw-card" role="dialog" aria-label="Добро пожаловать">
        <div class="cnw-mark"><span>CN</span></div>
        <div class="cnw-brand"><b>CN LOGISTICS</b><small>&amp; SOURCING</small></div>
        <div class="cnw-offer" hidden>
          <h2>Добро пожаловать в CN LOGISTICS!</h2>
          <p>Давайте быстро познакомимся с платформой. Покажем, где находятся основные функции и как ими пользоваться.</p>
          <div class="cnw-btns">
            <button class="btn btn-gold" type="button" data-start>Начать знакомство</button>
            <button class="btn btn-ghost" type="button" data-skip>Пропустить</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(ov);
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => ov.classList.add('in'));
    const offer = ov.querySelector('.cnw-offer');
    const showOffer = () => { ov.classList.add('revealed'); offer.hidden = false; offer.querySelector('[data-start]').focus(); };
    const delay = reduceMotion() ? 200 : 1700;      // ~1.7 c аккуратной заставки
    const tmr = setTimeout(showOffer, delay);
    const finish = () => { clearTimeout(tmr); ov.classList.remove('in'); setTimeout(() => ov.remove(), 260); document.body.style.overflow = ''; };
    ov.querySelector('[data-skip]').addEventListener('click', () => { markDone(); finish(); });
    ov.querySelector('[data-start]').addEventListener('click', () => { finish(); setTimeout(startTour, 280); });
    // Тап по заставке до появления кнопок — сразу показать предложение
    ov.addEventListener('click', (e) => { if (!ov.classList.contains('revealed') && !e.target.closest('button')) { clearTimeout(tmr); showOffer(); } });
  }

  /* ─── Экскурсия ─── */
  const STEPS = [
    { title: 'Главная панель', text: 'Это главная панель. Здесь слева — логотип и переход на главную, по центру — ваш прогресс обучения, а справа — быстрые кнопки разделов.', pick: () => '#topbar' },
    { title: 'Обучение', text: 'Раздел с уроками. Здесь вы смотрите видео, открываете текстовые материалы и памятки и продолжаете обучение с того места, где остановились.', pick: () => (isMobile() ? '[data-nav="lessons"]' : '#contentsBtn') },
    { title: 'Калькуляторы', text: 'Отдельный раздел расчётов. Здесь можно прикинуть примерную себестоимость товара и расходы на доставку по двум маршрутам: до Москвы и до Беларуси.', pick: () => (isMobile() ? '[data-nav="calc"]' : '.icon-btn[aria-label="Калькуляторы"]') },
    { title: 'Настройки', text: 'Здесь настройки оформления: можно выбрать тему сайта, посмотреть её предпросмотр и включить или выключить анимации.', pick: () => (isMobile() ? '[data-nav="settings"]' : '#settingsBtnTop') },
    { title: 'Профиль и партнёрская программа', text: 'Ваш профиль. Здесь личные данные, срок доступа и партнёрская программа — ваша реферальная ссылка и вознаграждение за приглашённых друзей (в разделе «Личный кабинет»).', pick: () => '#profile', open: true },
  ];

  let host = null, idx = 0, raf = 0, curStep = null, openedSettings = false;
  function startTour() {
    if (host) return;
    idx = 0; openedSettings = false;
    host = el('div', 'cn-tour');
    host.innerHTML = `
      <span class="cnt-mask cnt-top"></span><span class="cnt-mask cnt-bottom"></span>
      <span class="cnt-mask cnt-left"></span><span class="cnt-mask cnt-right"></span>
      <span class="cnt-ring" aria-hidden="true"></span>
      <div class="cnt-card" role="dialog" aria-live="polite">
        <div class="cnt-top-row"><span class="cnt-step"></span><button class="cnt-x" type="button" data-skip aria-label="Пропустить знакомство"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
        <h3 class="cnt-title"></h3>
        <p class="cnt-text"></p>
        <div class="cnt-dots"></div>
        <div class="cnt-btns">
          <button class="btn btn-ghost btn-sm" type="button" data-back>Назад</button>
          <button class="btn btn-gold btn-sm" type="button" data-next>Далее</button>
        </div>
      </div>`;
    document.body.appendChild(host);
    document.body.style.overflow = 'hidden';
    host.querySelector('[data-skip]').addEventListener('click', endTour);
    host.querySelector('[data-back]').addEventListener('click', () => go(idx - 1));
    host.querySelector('[data-next]').addEventListener('click', () => (idx >= STEPS.length - 1 ? finishTour() : go(idx + 1)));
    host.querySelector('.cnt-dots').innerHTML = STEPS.map((_, i) => `<i data-dot="${i}"></i>`).join('');
    host.querySelector('.cnt-dots').addEventListener('click', (e) => { const d = e.target.closest('[data-dot]'); if (d) go(+d.dataset.dot); });
    addEventListener('resize', place, { passive: true });
    addEventListener('scroll', place, { passive: true, capture: true });
    document.addEventListener('keydown', onKey, true);
    go(0);
  }
  function onKey(e) {
    if (!host) return;
    if (e.key === 'Escape') { e.stopPropagation(); endTour(); }
    else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); idx >= STEPS.length - 1 ? finishTour() : go(idx + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(idx - 1); }
  }
  async function go(i) {
    i = Math.max(0, Math.min(STEPS.length - 1, i));
    const prev = curStep;
    curStep = STEPS[i]; idx = i;
    // лишний шаг открыл настройки — закрываем, если уходим с него
    if (prev && prev.open && !curStep.open) { closeSettings(); openedSettings = false; }
    if (curStep.open && !openedSettings) { openSettings(); openedSettings = true; await frame(); await frame(); }
    host.querySelector('.cnt-step').textContent = `${i + 1} / ${STEPS.length}`;
    host.querySelector('.cnt-title').textContent = curStep.title;
    host.querySelector('.cnt-text').textContent = curStep.text;
    host.querySelector('[data-back]').style.visibility = i === 0 ? 'hidden' : 'visible';
    host.querySelector('[data-next]').textContent = i >= STEPS.length - 1 ? 'Завершить' : 'Далее';
    host.querySelectorAll('[data-dot]').forEach((d, k) => d.classList.toggle('on', k === i));
    place();
  }
  function target() {
    const sel = curStep.pick();
    let elm = document.querySelector(sel);
    if (!elm || !elm.offsetParent) elm = document.querySelector('#topbar'); // запасной вариант, если элемент скрыт
    return elm;
  }
  function place() {
    if (!host || !curStep) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const t = target(); if (!t) return;
      const r = t.getBoundingClientRect();
      const pad = 6;
      const x = Math.max(0, r.left - pad), y = Math.max(0, r.top - pad);
      const w = Math.min(innerWidth, r.right + pad) - x, h = Math.min(innerHeight, r.bottom + pad) - y;
      const ring = host.querySelector('.cnt-ring');
      ring.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
      host.querySelector('.cnt-top').style.cssText = `left:0;top:0;width:100%;height:${y}px`;
      host.querySelector('.cnt-bottom').style.cssText = `left:0;top:${y + h}px;width:100%;height:${Math.max(0, innerHeight - y - h)}px`;
      host.querySelector('.cnt-left').style.cssText = `left:0;top:${y}px;width:${x}px;height:${h}px`;
      host.querySelector('.cnt-right').style.cssText = `left:${x + w}px;top:${y}px;width:${Math.max(0, innerWidth - x - w)}px;height:${h}px`;
      // карточка: снизу от элемента, если он в верхней половине, иначе сверху — чтобы не перекрывать
      const card = host.querySelector('.cnt-card');
      card.style.visibility = 'hidden'; card.style.left = card.style.top = '0px';
      const cw = card.offsetWidth, ch = card.offsetHeight, gap = 12;
      let cx = Math.min(Math.max(12, x + w / 2 - cw / 2), innerWidth - cw - 12);
      const below = y + h + gap, above = y - ch - gap;
      let cy = (y + h / 2 < innerHeight / 2) ? below : above;
      if (cy < 12) cy = below; if (cy + ch > innerHeight - 12) cy = Math.max(12, above);
      card.style.left = `${cx}px`; card.style.top = `${cy}px`; card.style.visibility = 'visible';
    });
  }
  function teardown() {
    removeEventListener('resize', place);
    removeEventListener('scroll', place, { capture: true });
    document.removeEventListener('keydown', onKey, true);
    if (openedSettings) { closeSettings(); openedSettings = false; }
    host?.remove(); host = null; curStep = null;
    document.body.style.overflow = '';
  }
  function endTour() { markDone(); teardown(); }   // «Пропустить» — тоже отмечаем, чтобы не навязывать снова
  function finishTour() {
    if (openedSettings) { closeSettings(); openedSettings = false; }
    host.querySelector('.cnt-ring').style.cssText = 'display:none';
    ['cnt-top', 'cnt-bottom', 'cnt-left', 'cnt-right'].forEach((c) => (host.querySelector('.' + c).style.cssText = 'left:0;top:0;width:100%;height:0'));
    host.querySelector('.cnt-top').style.cssText = 'left:0;top:0;width:100%;height:100%';
    const card = host.querySelector('.cnt-card');
    card.classList.add('cnt-final');
    card.style.cssText = '';
    card.innerHTML = `<div class="cnt-final-ico"><svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg></div>
      <h3>Отлично! Теперь вы знаете основные возможности CN LOGISTICS.</h3>
      <p>Приятного обучения!</p>
      <div class="cnt-btns one"><button class="btn btn-gold" type="button" data-done>Начать обучение</button></div>`;
    card.querySelector('[data-done]').addEventListener('click', () => { markDone(); teardown(); });
    card.querySelector('[data-done]').focus();
  }

  const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
  return { maybeWelcome, startTour, tourDone };
}

function el(tag, cls) { const n = document.createElement(tag); n.className = cls; return n; }

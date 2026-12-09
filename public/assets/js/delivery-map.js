// Самостоятельный интерактивный блок маршрута: КИТАЙ → МОСКВА → БЕЛАРУСЬ.
// Три точки, светящаяся линия, плавно движущийся груз и карточки-пояснения.
// Это демонстрационная визуализация маршрута, а не отслеживание реальных грузов:
// никаких GPS-координат, статусов и сроков. Геометрия карты — общая (map-data.js),
// существующая карта урока 7 не затрагивается.
import { MAP } from './map-data.js';
import { icon, esc } from './format.js';

const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Catmull-Rom → плотная ломаная с накопленной длиной (как в route-map, локально)
function sampleSpline(pts, perSeg = 40) {
  const out = [], segStart = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    segStart.push(out.length);
    for (let k = 0; k < perSeg; k++) {
      const t = k / perSeg, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  segStart.push(out.length);
  out.push(pts[pts.length - 1]);
  const len = [0];
  for (let i = 1; i < out.length; i++) len.push(len[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  return { pts: out, len, segStart, total: len[len.length - 1] };
}
function pointAt(S, L) {
  L = Math.max(0, Math.min(S.total, L));
  let lo = 0, hi = S.len.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S.len[m] <= L) lo = m; else hi = m; }
  const span = S.len[hi] - S.len[lo] || 1, t = (L - S.len[lo]) / span;
  return [S.pts[lo][0] + (S.pts[hi][0] - S.pts[lo][0]) * t, S.pts[lo][1] + (S.pts[hi][1] - S.pts[lo][1]) * t];
}

const POINTS = [
  { key: 'cn', label: 'Китай', sub: 'Отправление', wp: 0, flag: '🇨🇳', steps: [
    'Товар поступает на склад карго.',
    'Проходит обработку и подготовку к отправке.',
    'Далее отправляется по маршруту доставки.',
  ] },
  { key: 'mow', label: 'Москва', sub: 'Транзит', wp: 11, flag: '🇷🇺', steps: [
    'Груз прибывает в Москву.',
    'Проходит промежуточный логистический этап.',
    'Далее отправляется в Беларусь.',
  ] },
  { key: 'by', label: 'Беларусь', sub: 'Получение', wp: 13, flag: '🇧🇾', steps: [
    'Груз прибывает в Беларусь.',
    'Проходит заключительный этап доставки.',
    'После этого клиент получает свой заказ.',
  ] },
];

export function mountDeliveryMap(root) {
  const S = sampleSpline(MAP.route);
  const Lof = (wp) => S.len[S.segStart[wp]] ?? S.total;
  POINTS.forEach((p) => { p.L = Lof(p.wp); [p.x, p.y] = pointAt(S, p.L); });
  const C = MAP.cities;
  const routeD = 'M' + S.pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
  const grat = [];
  for (let x = 50; x < 1000; x += 100) grat.push(`M${x} 0V620`);
  for (let y = 40; y < 620; y += 100) grat.push(`M0 ${y}H1000`);

  root.innerHTML = `
  <div class="dmap-head">
    <p class="eyebrow">Маршрут доставки</p>
    <h2>Китай → Москва → Беларусь</h2>
    <p class="dmap-lead">Нажмите на любую точку маршрута, чтобы увидеть, что происходит с грузом на этом этапе.</p>
  </div>
  <div class="dmap-body">
    <div class="route-map dmap-canvas" aria-label="Схема маршрута Китай — Москва — Беларусь">
      <svg viewBox="0 0 1000 620" preserveAspectRatio="xMidYMid meet" role="img" aria-labelledby="dmTitle">
        <title id="dmTitle">Учебная схема маршрута доставки: Китай, Москва, Беларусь</title>
        <defs>
          <radialGradient id="dmSea" cx="60%" cy="40%" r="80%"><stop offset="0" style="stop-color:var(--map-sea-1)"/><stop offset="1" style="stop-color:var(--map-sea-2)"/></radialGradient>
          <linearGradient id="rtGrad" x1="1" x2="0"><stop offset="0" stop-color="#a32a40"/><stop offset=".5" stop-color="#c9a96a"/><stop offset="1" stop-color="#f6edd6"/></linearGradient>
          <filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        <rect width="1000" height="620" fill="url(#dmSea)"/>
        <path class="grat" d="${grat.join('')}"/>
        <path class="land" d="${MAP.land}"/>
        <path class="land hl-ru" d="${MAP.hl.ru || ''}"/><path class="land hl-kz" d="${MAP.hl.kz || ''}"/><path class="land hl-mn" d="${MAP.hl.mn || ''}"/>
        <path class="land hl-cn" d="${MAP.hl.cn || ''}"/><path class="land hl-by" d="${MAP.hl.by || ''}"/>
        <path class="borders" d="${MAP.borders}"/>
        <g aria-hidden="true">
          <text class="country" x="${MAP.labels.cn[0]}" y="${MAP.labels.cn[1]}" text-anchor="middle">Китай</text>
          <text class="country" x="${MAP.labels.ru[0]}" y="${MAP.labels.ru[1]}" text-anchor="middle">Россия</text>
        </g>
        <path class="rt-base" d="${routeD}"/>
        <path class="dm-flow" d="${routeD}"/>
        <path class="rt-prog" d="${routeD}" stroke-dasharray="${S.total.toFixed(1)}" stroke-dashoffset="${S.total.toFixed(1)}"/>
        <g class="dm-points">${POINTS.map((p, i) => `
          <g class="dm-pt" data-pt="${i}" tabindex="0" role="button" aria-label="Точка маршрута: ${p.label}" transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})">
            <circle class="dm-pt-hit" r="22" fill="transparent"/>
            <circle class="dm-pt-ping" r="9"/>
            <circle class="dm-pt-dot" r="7"/>
            <text class="dm-pt-lbl" y="-16" text-anchor="middle">${esc(p.label)}</text>
          </g>`).join('')}</g>
        <g class="marker dm-marker" style="pointer-events:none">
          <circle class="marker-halo" r="20"><animate attributeName="r" values="14;24;14" dur="2.4s" repeatCount="indefinite"/></circle>
          <circle class="marker-core" r="11"/>
          <g transform="translate(-7 -7) scale(.58)" stroke="var(--on-gold)" stroke-width="2.4" fill="none"><path d="M2 6h11v10H2zM13 9h4l4 4v3h-8"/><circle cx="6" cy="17.5" r="2"/><circle cx="17" cy="17.5" r="2"/></g>
        </g>
      </svg>
      <div class="dm-steps" role="tablist" aria-label="Точки маршрута">
        ${POINTS.map((p, i) => `<button type="button" role="tab" class="dm-step" data-pt="${i}" aria-selected="false"><span class="dm-step-n">${i + 1}</span><b>${esc(p.label)}</b><small>${esc(p.sub)}</small></button>`).join('')}
      </div>
    </div>
    <div class="dmap-card" aria-live="polite"></div>
  </div>
  <p class="route-disclaimer">${icon('info')}<span>Это демонстрационная схема маршрута для наглядности. Она не показывает реальное местоположение, статусы или сроки доставки конкретного груза.</span></p>`;

  const svg = root.querySelector('svg');
  const prog = root.querySelector('.rt-prog');
  const marker = root.querySelector('.dm-marker');
  const card = root.querySelector('.dmap-card');
  const ptEls = [...root.querySelectorAll('.dm-pt')];
  const stepEls = [...root.querySelectorAll('.dm-step')];

  let active = -1, pos = 0, target = 0, raf = 0, dwellTimer = 0, autoOn = !reduce();

  const renderCard = (i) => {
    const p = POINTS[i];
    card.classList.remove('swap'); void card.offsetWidth; card.classList.add('swap');
    card.innerHTML = `<div class="dmc-top"><span class="dmc-n">Точка ${i + 1} из 3</span><span class="dmc-flag" aria-hidden="true">${p.flag}</span></div>
      <h3>${esc(p.label)}</h3><p class="dmc-sub">${icon('pin')}${esc(p.sub)}</p>
      <ol class="dmc-steps">${p.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
      <div class="dmc-nav"><button type="button" class="btn btn-ghost btn-sm" data-dm-prev>${icon('arrowL')}Назад</button><button type="button" class="btn btn-gold btn-sm" data-dm-next>${i < 2 ? 'Следующая точка' : 'В начало'}${icon('arrow')}</button></div>`;
  };
  const setActive = (i) => {
    if (i === active) return;
    active = i;
    ptEls.forEach((el, k) => el.classList.toggle('on', k === i));
    stepEls.forEach((el, k) => { el.classList.toggle('on', k === i); el.setAttribute('aria-selected', String(k === i)); });
    renderCard(i);
  };
  const placeMarker = (L) => {
    const [x, y] = pointAt(S, L);
    marker.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    prog.setAttribute('stroke-dashoffset', (S.total - L).toFixed(1));
  };

  // Плавное перемещение груза к выбранной точке
  const animateTo = (L) => {
    target = L;
    if (reduce()) { pos = L; placeMarker(L); return; }
    if (raf) return;
    const tick = () => {
      pos += (target - pos) * 0.08;
      if (Math.abs(target - pos) < 0.5) { pos = target; placeMarker(pos); raf = 0; return; }
      placeMarker(pos);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };

  const go = (i, user) => {
    i = (i + POINTS.length) % POINTS.length;
    setActive(i);
    animateTo(POINTS[i].L);
    if (user) { autoOn = false; scheduleAuto(6000); }
  };

  // Автопоказ точек по кругу (пауза при наведении/взаимодействии)
  const scheduleAuto = (delay = 4200) => {
    clearTimeout(dwellTimer);
    if (reduce()) return;
    dwellTimer = setTimeout(() => { autoOn = true; }, delay);
  };
  let cycleTimer = setInterval(() => {
    if (!autoOn || document.hidden) return;
    go((active + 1) % POINTS.length, false);
  }, 4200);

  ptEls.forEach((el) => {
    el.addEventListener('click', () => go(+el.dataset.pt, true));
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(+el.dataset.pt, true); } });
  });
  stepEls.forEach((el) => el.addEventListener('click', () => go(+el.dataset.pt, true)));
  card.addEventListener('click', (e) => {
    if (e.target.closest('[data-dm-next]')) go(active + 1, true);
    else if (e.target.closest('[data-dm-prev]')) go(active - 1, true);
  });
  root.addEventListener('pointerenter', () => { autoOn = false; clearTimeout(dwellTimer); });
  root.addEventListener('pointerleave', () => scheduleAuto());

  placeMarker(0);
  go(0, false);

  return () => { cancelAnimationFrame(raf); clearInterval(cycleTimer); clearTimeout(dwellTimer); };
}

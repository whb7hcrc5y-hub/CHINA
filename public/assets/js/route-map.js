// Интерактивная карта маршрута: Китай → Москва → Беларусь.
// Геометрия — реальные границы (Natural Earth), см. scripts/build-map.mjs.
import { MAP } from './map-data.js';
import { icon, esc, fmt } from './format.js';

const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Catmull-Rom → плотная ломаная с накопленной длиной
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

export function mountRoute(root, cfg) {
  const stages = cfg.stages;
  const S = sampleSpline(MAP.route);
  const wp = (i) => S.len[S.segStart[i]]; // длина до точки маршрута i
  // Индексы точек маршрута: 0 Ханчжоу, 1 Гуанчжоу, 11 Москва, 13 Минск
  const HZ = wp(0), GZ = wp(1), MOW = wp(11), MSQ = S.total;
  const anchors = [HZ, HZ, GZ, GZ, GZ, MOW, MOW, MOW, MSQ, MSQ, MSQ]; // начало каждого этапа + финиш
  const ats = [...stages.map((s) => s.at), 1];

  const geoAt = (s) => {
    let i = 0;
    while (i < stages.length - 1 && s >= ats[i + 1]) i++;
    const a = ats[i], b = ats[i + 1];
    const t = b > a ? Math.min(1, Math.max(0, (s - a) / (b - a))) : 1;
    const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; // плавность внутри этапа
    return { i, L: anchors[i] + (anchors[i + 1] - anchors[i]) * e };
  };
  const stageIdxAt = (s) => geoAt(s).i;

  const C = MAP.cities;
  const cities = [
    ['moscow', 'Москва', 'major', -14, -14, 'end'], ['minsk', 'Минск', 'major', -12, 26, 'end'], ['guangzhou', 'Гуанчжоу', 'major', 12, 22, 'start'],
    ['hangzhou', 'Ханчжоу', 'minor', 12, -8, 'start'], ['urumqi', 'Урумчи', 'minor', 0, -12, 'middle'], ['khorgos', 'Хоргос', 'minor', -6, 22, 'end'],
    ['astana', 'Астана', 'minor', 10, -8, 'start'], ['kazan', 'Казань', 'minor', 0, -12, 'middle'], ['beijing', 'Пекин', 'minor', 10, -6, 'start'],
    ['wuhan', 'Ухань', 'minor', -8, 18, 'end'], ['smolensk', 'Смоленск', 'minor', 0, 22, 'middle'],
  ];
  const routeD = 'M' + S.pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
  const grat = [];
  for (let x = 50; x < 1000; x += 100) grat.push(`M${x} 0V620`);
  for (let y = 40; y < 620; y += 100) grat.push(`M0 ${y}H1000`);

  root.innerHTML = `
  <div class="route-body">
    <div class="route-map" aria-label="Карта маршрута доставки">
      <svg viewBox="0 0 1000 620" preserveAspectRatio="xMidYMid slice" role="img" aria-labelledby="rtTitle">
        <title id="rtTitle">Учебная схема маршрута: Китай — Москва — Беларусь</title>
        <defs>
          <radialGradient id="sea" cx="60%" cy="40%" r="80%"><stop offset="0" style="stop-color:var(--map-sea-1)"/><stop offset="1" style="stop-color:var(--map-sea-2)"/></radialGradient>
          <linearGradient id="rtGrad" x1="1" x2="0"><stop offset="0" stop-color="#a32a40"/><stop offset=".5" stop-color="#c9a96a"/><stop offset="1" stop-color="#f6edd6"/></linearGradient>
          <filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        </defs>
        <rect width="1000" height="620" fill="url(#sea)"/>
        <path class="grat" d="${grat.join('')}"/>
        <path class="land" d="${MAP.land}"/>
        <path class="land hl-ru" d="${MAP.hl.ru || ''}"/><path class="land hl-kz" d="${MAP.hl.kz || ''}"/><path class="land hl-mn" d="${MAP.hl.mn || ''}"/>
        <path class="land hl-cn" d="${MAP.hl.cn || ''}"/><path class="land hl-by" d="${MAP.hl.by || ''}"/>
        <path class="borders" d="${MAP.borders}"/>
        <g aria-hidden="true">
          <text class="country" x="${MAP.labels.cn[0]}" y="${MAP.labels.cn[1]}" text-anchor="middle">Китай</text>
          <text class="country" x="${MAP.labels.ru[0]}" y="${MAP.labels.ru[1]}" text-anchor="middle">Россия</text>
          <text class="country" x="${MAP.labels.kz[0]}" y="${MAP.labels.kz[1]}" text-anchor="middle" style="font-size:17px">Казахстан</text>
          <text class="country" x="${MAP.labels.mn[0]}" y="${MAP.labels.mn[1]}" text-anchor="middle" style="font-size:15px">Монголия</text>
          <text class="country" x="${MAP.labels.by[0] - 6}" y="${MAP.labels.by[1] + 34}" text-anchor="middle" style="font-size:13px;fill:rgba(232,216,176,.4)">Беларусь</text>
        </g>
        <path class="rt-base" d="${routeD}"/>
        <path class="rt-prog" d="${routeD}" stroke-dasharray="${S.total.toFixed(1)}" stroke-dashoffset="${S.total.toFixed(1)}"/>
        <g class="cities">${cities.map(([k, n, cls, dx, dy, anc]) => `<g class="city ${cls}"><circle cx="${C[k][0]}" cy="${C[k][1]}" r="${cls === 'major' ? 5.5 : 3.2}"/><text x="${C[k][0] + dx}" y="${C[k][1] + dy}" text-anchor="${anc}">${n}</text></g>`).join('')}</g>
        <g class="stage-dots">${stages.map((s, i) => { const [x, y] = pointAt(S, anchors[i] + (i === 3 ? 0 : 0)); return `<circle class="stage-dot" data-s="${i}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="0"/>`; }).join('')}</g>
        <g class="marker" style="pointer-events:none">
          <circle class="marker-halo" r="20"><animate attributeName="r" values="14;24;14" dur="2.4s" repeatCount="indefinite"/></circle>
          <circle class="marker-core" r="11"/>
          <g transform="translate(-7 -7) scale(.58)" stroke="#1b1306" stroke-width="2.4" fill="none">${'<path d="M2 6h11v10H2zM13 9h4l4 4v3h-8"/><circle cx="6" cy="17.5" r="2"/><circle cx="17" cy="17.5" r="2"/>'}</g>
        </g>
      </svg>
    </div>
    <div class="route-panel">
      <div class="route-top">
        <div class="route-pct" aria-live="off"><span data-pct>0</span><small>% пути</small></div>
        <div class="route-btns">
          <button class="icon-btn" type="button" data-step="-1" aria-label="Предыдущий этап">${icon('arrowL')}</button>
          <button class="btn btn-gold" type="button" data-play>${icon('play')}<span>Запустить маршрут</span></button>
          <button class="icon-btn" type="button" data-step="1" aria-label="Следующий этап">${icon('arrow')}</button>
        </div>
      </div>
      <div class="slider" role="slider" tabindex="0" aria-label="Положение груза на маршруте" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
        <div class="slider-track"></div><div class="slider-fill"></div>
        <div class="slider-ticks">${stages.map((s) => `<i style="left:${s.at * 100}%"></i>`).join('')}</div>
        <div class="slider-thumb">${icon('truck')}</div>
      </div>
      <div class="route-stage"></div>
      <ol class="route-list">${stages.map((s, i) => `<li><button type="button" data-go="${i}"><span>${i + 1}</span><span>${esc(s.title)}</span></button></li>`).join('')}</ol>
    </div>
  </div>
  <p class="route-disclaimer">${icon('info')}<span>${esc(cfg.disclaimer)}</span></p>`;

  const svg = root.querySelector('svg');
  const mapBox = root.querySelector('.route-map');
  const prog = root.querySelector('.rt-prog');
  const marker = root.querySelector('.marker');
  const dots = [...root.querySelectorAll('.stage-dot')];
  const pctEl = root.querySelector('[data-pct]');
  const slider = root.querySelector('.slider');
  const fill = root.querySelector('.slider-fill');
  const thumb = root.querySelector('.slider-thumb');
  const ticks = [...root.querySelectorAll('.slider-ticks i')];
  const stageBox = root.querySelector('.route-stage');
  const listBtns = [...root.querySelectorAll('[data-go]')];
  const playBtn = root.querySelector('[data-play]');
  dots.forEach((d) => d.setAttribute('r', '5'));

  let s = 0, shownStage = -1, playing = false, raf = 0, last = 0, stepTimer = 0;
  let cam = null; // текущая камера (для мобильных)

  const renderStage = (i) => {
    const st = stages[i], nx = stages[i + 1];
    stageBox.classList.remove('swap'); void stageBox.offsetWidth; stageBox.classList.add('swap');
    stageBox.innerHTML = `<div class="rs-n">ЭТАП ${String(i + 1).padStart(2, '0')} / ${stages.length}</div>
      <h4>${esc(st.title)}</h4><div class="rs-place">${icon('pin')}${esc(st.place)}</div>
      <p>${fmt(st.text)}</p><div class="rs-you">${icon('user')}<span><b>Ваше действие:</b> ${fmt(st.you)}</span></div>
      <div class="rs-next">${nx ? `Следующая точка: <b>${esc(nx.title)}</b> · ${esc(nx.place)}` : '<b>Финиш маршрута.</b> Груз у вас — поздравляем!'}</div>`;
    listBtns.forEach((b, k) => { b.classList.toggle('cur', k === i); b.classList.toggle('passed', k < i); });
  };

  const camera = (x, y, instant) => {
    const w = mapBox.clientWidth, h = mapBox.clientHeight;
    if (!w || !h) return;
    const aspect = w / h;
    const full = aspect >= 1000 / 620 - 0.05;
    let vw, vh;
    if (full) { vw = 1000; vh = 620; x = 500; y = 310; }
    else { vh = Math.min(620, 560); vw = vh * aspect; if (vw > 1000) { vw = 1000; vh = vw / aspect; } }
    let cx = Math.max(vw / 2, Math.min(1000 - vw / 2, x));
    let cy = Math.max(vh / 2, Math.min(620 - vh / 2, y));
    if (!cam || instant) cam = { cx, cy };
    else { cam.cx += (cx - cam.cx) * 0.12; cam.cy += (cy - cam.cy) * 0.12; }
    svg.setAttribute('viewBox', `${(cam.cx - vw / 2).toFixed(1)} ${(cam.cy - vh / 2).toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`);
    return Math.abs(cx - cam.cx) > 0.5 || Math.abs(cy - cam.cy) > 0.5;
  };

  let camRaf = 0;
  const update = (instantCam = false) => {
    const { i, L } = geoAt(s);
    const [x, y] = pointAt(S, L);
    marker.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    prog.setAttribute('stroke-dashoffset', (S.total - L).toFixed(1));
    const pct = Math.round(s * 100);
    pctEl.textContent = pct;
    slider.setAttribute('aria-valuenow', pct);
    slider.setAttribute('aria-valuetext', `${pct}% — ${stages[i].title}`);
    fill.style.width = `${s * 100}%`;
    thumb.style.left = `${s * 100}%`;
    ticks.forEach((t, k) => t.classList.toggle('on', s >= stages[k].at));
    dots.forEach((d, k) => { d.classList.toggle('passed', k < i); d.classList.toggle('cur', k === i); });
    if (i !== shownStage) { shownStage = i; renderStage(i); }
    cancelAnimationFrame(camRaf);
    const follow = () => { if (camera(x, y, instantCam) && !reduce()) camRaf = requestAnimationFrame(follow); };
    if (reduce()) camera(x, y, true); else follow();
  };

  const set = (v, instant) => { s = Math.max(0, Math.min(1, v)); update(instant); };

  const setPlaying = (on) => {
    playing = on;
    playBtn.innerHTML = on ? `${icon('pause')}<span>Пауза</span>` : `${icon('play')}<span>${s >= 1 ? 'Запустить снова' : s > 0 ? 'Продолжить' : 'Запустить маршрут'}</span>`;
    cancelAnimationFrame(raf); clearInterval(stepTimer);
    if (!on) return;
    if (s >= 1) set(0, true);
    if (reduce()) {
      stepTimer = setInterval(() => {
        const i = stageIdxAt(s);
        if (i >= stages.length - 1) { set(1); setPlaying(false); return; }
        set(stages[i + 1].at);
      }, 2600);
      return;
    }
    last = performance.now();
    const tick = (now) => {
      const dt = Math.min(64, now - last); last = now;
      // медленнее на коротких этапах в Китае, чтобы успеть прочитать
      const i = stageIdxAt(s);
      const span = (stages[i + 1]?.at ?? 1) - stages[i].at;
      const speed = Math.max(0.012, span) / 3600; // ≈3.6 c на этап
      set(s + dt * speed);
      if (s >= 1) { setPlaying(false); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };

  playBtn.addEventListener('click', () => setPlaying(!playing));
  root.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => {
    setPlaying(false);
    const i = stageIdxAt(s), d = +b.dataset.step;
    const j = Math.max(0, Math.min(stages.length - 1, i + d));
    set(d > 0 && i === stages.length - 1 ? 1 : stages[j].at);
  }));
  listBtns.forEach((b) => b.addEventListener('click', () => { setPlaying(false); set(stages[+b.dataset.go].at); }));
  dots.forEach((d) => d.addEventListener('click', () => { setPlaying(false); set(stages[+d.dataset.s].at); }));

  // Пользовательский ползунок: pointer events (iOS/Android/мышь) + клавиатура
  const fromX = (e) => { const r = slider.getBoundingClientRect(); return (e.clientX - r.left) / r.width; };
  let drag = false;
  slider.addEventListener('pointerdown', (e) => { drag = true; slider.setPointerCapture(e.pointerId); setPlaying(false); set(fromX(e)); slider.focus({ preventScroll: true }); });
  slider.addEventListener('pointermove', (e) => { if (drag) set(fromX(e)); });
  const end = () => { drag = false; };
  slider.addEventListener('pointerup', end); slider.addEventListener('pointercancel', end);
  slider.style.touchAction = 'none';
  slider.addEventListener('keydown', (e) => {
    const k = e.key; let v = null;
    if (k === 'ArrowRight' || k === 'ArrowUp') v = s + 0.01;
    else if (k === 'ArrowLeft' || k === 'ArrowDown') v = s - 0.01;
    else if (k === 'PageUp') { const i = stageIdxAt(s); v = stages[Math.min(stages.length - 1, i + 1)].at; }
    else if (k === 'PageDown') { const i = stageIdxAt(s); v = stages[Math.max(0, i - 1)].at; }
    else if (k === 'Home') v = 0; else if (k === 'End') v = 1;
    else if (k === ' ' || k === 'Enter') { e.preventDefault(); setPlaying(!playing); return; }
    if (v !== null) { e.preventDefault(); setPlaying(false); set(v); }
  });

  const ro = new ResizeObserver(() => update(true));
  ro.observe(mapBox);
  set(0, true);

  return () => { cancelAnimationFrame(raf); cancelAnimationFrame(camRaf); clearInterval(stepTimer); ro.disconnect(); };
}

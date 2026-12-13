// Главный экран: векторная анимированная сцена (небо, самолёт, облака,
// линии маршрутов, порт и город, фура с контейнером) + параллакс.
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function heroSky() {
  const r = rng(7);
  const stars = Array.from({ length: 46 }, () => {
    const x = (r() * 1600).toFixed(0), y = (r() * 470).toFixed(0), rad = (0.6 + r() * 1.3).toFixed(1);
    return `<circle class="twinkle" cx="${x}" cy="${y}" r="${rad}" style="fill:var(--star)" opacity="${(0.25 + r() * 0.6).toFixed(2)}" style="animation-delay:${(r() * 4).toFixed(1)}s"/>`;
  }).join('');
  const motes = Array.from({ length: 16 }, () => {
    const x = (r() * 1600).toFixed(0), y = (520 + r() * 380).toFixed(0);
    return `<circle class="mote" cx="${x}" cy="${y}" r="${(0.8 + r() * 1.6).toFixed(1)}" style="fill:var(--gold-2)" opacity="${(0.25 + r() * 0.5).toFixed(2)}" style="animation-duration:${(9 + r() * 12).toFixed(1)}s;animation-delay:-${(r() * 12).toFixed(1)}s"/>`;
  }).join('');
  const cloud = (y, s, dur, delay, op) => `<g class="cloud" style="animation-duration:${dur}s;animation-delay:-${delay}s"><g transform="translate(0 ${y}) scale(${s})" opacity="${op}">
      <ellipse cx="0" cy="0" rx="260" ry="46" fill="url(#cl)"/><ellipse cx="120" cy="-24" rx="170" ry="44" fill="url(#cl)"/><ellipse cx="-110" cy="-12" rx="150" ry="34" fill="url(#cl)"/></g></g>`;
  return `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--sky-0)"/><stop offset=".45" style="stop-color:var(--sky-1)"/><stop offset=".72" style="stop-color:var(--sky-2)"/><stop offset=".86" style="stop-color:var(--sky-3)"/><stop offset="1" style="stop-color:var(--sky-4)"/></linearGradient>
    <radialGradient id="haze" cx="72%" cy="58%" r="55%"><stop offset="0" style="stop-color:var(--haze-1)" stop-opacity=".32"/><stop offset=".5" style="stop-color:var(--haze-2)" stop-opacity=".16"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
    <radialGradient id="cl"><stop offset="0" style="stop-color:var(--cloud)" stop-opacity=".55"/><stop offset="1" style="stop-color:var(--cloud)" stop-opacity="0"/></radialGradient>
    <linearGradient id="arc" x1="0" x2="1"><stop offset="0" style="stop-color:var(--gold)" stop-opacity="0"/><stop offset=".3" style="stop-color:var(--gold-2)" stop-opacity=".9"/><stop offset="1" style="stop-color:var(--gold)" stop-opacity=".2"/></linearGradient>
    <linearGradient id="trail" x1="1" x2="0"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#sky)"/>
  <rect width="1600" height="900" fill="url(#haze)"/>
  <g data-depth="0.15">${stars}</g>
  <g data-depth="0.25">${cloud(150, 1, 140, 30, 0.9)}${cloud(260, 0.7, 180, 110, 0.7)}${cloud(90, 0.55, 210, 60, 0.6)}</g>
  <g data-depth="0.35" fill="none" stroke-linecap="round">
    <path class="route-draw" d="M1480 560 C 1240 300, 900 260, 640 380 S 220 520, 60 330" stroke="url(#arc)" stroke-width="1.6"/>
    <path class="route-line" d="M1480 560 C 1240 300, 900 260, 640 380 S 220 520, 60 330" style="stroke:var(--gold-2)" stroke-opacity=".55" stroke-width="1.4"/>
    <path class="route-draw" d="M1500 420 C 1300 200, 1000 140, 760 220" stroke="url(#arc)" stroke-width="1" opacity=".6" style="animation-delay:1.4s"/>
    <g style="fill:var(--gold-3)"><circle cx="640" cy="380" r="3.5"/><circle cx="1480" cy="560" r="3.5"/><circle cx="60" cy="330" r="3"/></g>
    <circle class="node-pulse" cx="640" cy="380" r="6" stroke="#e8d8b0"/><circle class="node-pulse" cx="1480" cy="560" r="6" stroke="#e8d8b0" style="animation-delay:1.2s"/>
  </g>
  <g class="plane"><g transform="translate(0 210) rotate(-4)">
    <path d="M-260 2 L-6 2" stroke="url(#trail)" stroke-width="2.4"/>
    <g fill="#c9ccd6"><path d="M0 0 C 8 -3 40 -4 60 -2 C 68 -1 72 1 66 3 C 50 5 12 5 0 3 Z"/><path d="M28 -1 L 14 -20 L 22 -20 L 42 -1 Z" opacity=".9"/><path d="M30 3 L 18 16 L 26 16 L 42 3 Z" opacity=".75"/><path d="M2 0 L -6 -12 L 0 -12 L 10 -1 Z"/></g>
    <circle class="blink" cx="20" cy="-19" r="1.8" fill="#ff5a5a"/><circle cx="66" cy="1" r="1.2" fill="#fff"/>
  </g></g>
  <g data-depth="0.5">${motes}</g>
</svg>`;
}

/* Полоса с городом, портом, дорогой и фурой. Ширина viewBox подстраивается под экран. */
function truckSvg() {
  const ribs = Array.from({ length: 25 }, (_, i) => `<path d="M${8 + i * 14} -114V-26" stroke="#3a0b15" stroke-width="2.2"/>`).join('');
  const wheel = (x) => `<g transform="translate(${x} -13)"><circle r="13.5" fill="#07090e"/><circle r="8" fill="#1b2236"/><g class="wheel"><circle r="8" fill="none" stroke="#c9a96a" stroke-width="1.4" stroke-dasharray="3 3.3"/><path d="M-6 0H6M0 -6V6" stroke="#8a7449" stroke-width="1.4"/></g><circle r="2.2" fill="#c9a96a"/></g>`;
  return `<g class="truck">
    <ellipse cx="240" cy="2" rx="270" ry="7" fill="#000" opacity=".55"/>
    <path d="M478 -34 L 760 -92 L 760 28 Z" fill="url(#beam)"/>
    <!-- контейнер -->
    <rect x="0" y="-118" width="362" height="94" rx="2" fill="url(#cont)"/>
    ${ribs}
    <rect x="0" y="-118" width="362" height="6" fill="#8f1d2f"/><rect x="0" y="-30" width="362" height="6" fill="#4a0c18"/>
    <g fill="#c9a96a"><rect x="0" y="-118" width="8" height="8"/><rect x="354" y="-118" width="8" height="8"/><rect x="0" y="-32" width="8" height="8"/><rect x="354" y="-32" width="8" height="8"/></g>
    <rect x="96" y="-86" width="170" height="30" fill="#4a0c18" opacity=".85"/>
    <text x="181" y="-66" text-anchor="middle" fill="#e8d8b0" font-family="Manrope,Arial,sans-serif" font-weight="800" font-size="15" letter-spacing="2.5">CN LOGISTICS</text>
    <text x="181" y="-48" text-anchor="middle" fill="#c9a96a" font-family="Manrope,Arial,sans-serif" font-weight="700" font-size="8" letter-spacing="3.5">&amp; SOURCING</text>
    <!-- шасси -->
    <rect x="-4" y="-24" width="486" height="9" fill="#0b0e16"/>
    <g fill="#e3a24c">${[30, 110, 190, 250].map((x) => `<rect x="${x}" y="-20" width="5" height="3" rx="1"/>`).join('')}</g>
    <rect x="-6" y="-30" width="5" height="10" fill="#c23a2c"/>
    <!-- кабина -->
    <path d="M372 -16 V -110 Q 372 -116 378 -116 H 386 L 404 -128 H 452 Q 458 -128 458 -122 V -114 Q 466 -112 470 -102 L 480 -46 V -16 Z" fill="url(#cab)"/>
    <path d="M386 -116 L 404 -128 H 452 Q 458 -128 458 -122 V -116 Z" fill="#1d3566"/>
    <path d="M440 -106 H 460 Q 464 -105 466 -98 L 472 -68 H 440 Z" fill="url(#glass)"/>
    <rect x="398" y="-104" width="34" height="32" rx="3" fill="url(#glass)"/>
    <path d="M436 -108 V -24" stroke="#0a1328" stroke-width="1.6"/>
    <path d="M394 -60 H 432" stroke="#c9a96a" stroke-width="1.2" opacity=".7"/>
    <rect x="474" y="-62" width="6" height="26" fill="#0a1328"/>${[0, 1, 2, 3].map((k) => `<path d="M474 ${-58 + k * 6}H480" stroke="#c9a96a" stroke-width="1"/>`).join('')}
    <rect x="471" y="-36" width="10" height="7" rx="2" fill="#fff6dc"/><circle cx="478" cy="-32" r="10" fill="#fff6dc" opacity=".22"/>
    <rect x="463" y="-110" width="3" height="16" fill="#0a1328"/><rect x="466" y="-112" width="7" height="12" rx="1.5" fill="#1d3566"/>
    <rect x="368" y="-140" width="4" height="40" rx="2" fill="#8a8f9c"/>
    <path d="M470 -18 H 484 V -12 H 468 Z" fill="#c9a96a"/>
    ${wheel(40)}${wheel(72)}${wheel(104)}${wheel(352)}${wheel(384)}${wheel(452)}
  </g>`;
}

function skyline(W, H) {
  const r = rng(42);
  const base = H - 112; // горизонт
  let s = '';
  // дальний город
  for (let x = -20; x < W; ) {
    const w = 26 + r() * 46, h = 40 + r() * 120 * (0.5 + 0.5 * Math.sin(x / 260));
    s += `<rect x="${x.toFixed(0)}" y="${(base - h).toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}" style="fill:var(--city-1)"/>`;
    for (let k = 0; k < h / 18; k++) if (r() > 0.72) s += `<rect class="${r() > 0.85 ? 'twinkle' : ''}" x="${(x + 5 + r() * (w - 12)).toFixed(0)}" y="${(base - h + 8 + k * 16).toFixed(0)}" width="3" height="4" style="fill:var(--window)" opacity="${(0.35 + r() * 0.5).toFixed(2)}"/>`;
    x += w + 2 + r() * 8;
  }
  // телебашня и пагода
  const tx = W * 0.68, px = W * 0.22;
  s += `<g style="fill:var(--city-2)"><rect x="${tx - 3}" y="${base - 230}" width="6" height="230"/><circle cx="${tx}" cy="${base - 168}" r="16"/><circle cx="${tx}" cy="${base - 104}" r="11"/><path d="M${tx - 22} ${base} L ${tx} ${base - 160} L ${tx + 22} ${base} Z"/></g><circle class="blink" cx="${tx}" cy="${base - 232}" r="2.4" fill="#ff5a5a"/>`;
  s += `<g style="fill:var(--city-3)">${[0, 1, 2, 3, 4].map((k) => { const y = base - 30 - k * 26, w = 70 - k * 11; return `<path d="M${px - w / 2 - 10} ${y} Q ${px} ${y - 8} ${px + w / 2 + 10} ${y} L ${px + w / 2} ${y - 6} H ${px - w / 2} Z"/><rect x="${px - w / 2 + 6}" y="${y}" width="${w - 12}" height="22"/>`; }).join('')}<rect x="${px - 1.5}" y="${base - 175}" width="3" height="40"/></g>`;
  // портовые краны и контейнеры
  const crane = (cx, sc) => `<g transform="translate(${cx} ${base}) scale(${sc})" fill="none" style="stroke:var(--crane)" stroke-width="5">
      <path d="M0 0 V -150 M46 0 V -150 M0 -150 H 46 M-70 -150 H 120 M0 -110 L 46 -150 M0 -150 L46 -110"/><path d="M-70 -150 L 23 -200 L 120 -150" stroke-width="3"/>
      <rect x="-48" y="-146" width="16" height="10" style="fill:var(--crane)"/><path d="M-40 -136 V -70" stroke-width="1.5"/></g><circle class="crane-light" cx="${cx + 23 * sc}" cy="${base - 200 * sc}" r="2.6" fill="#ff5a5a"/>`;
  const conts = (x0, n) => { let c = ''; const col = ['#3b0f1a', '#13254a', '#4a3b1c', '#1d2b45', '#5c1220']; for (let i = 0; i < n; i++) for (let j = 0; j < 1 + ((i * 7) % 3); j++) c += `<rect x="${x0 + i * 30}" y="${base - 14 - j * 14}" width="28" height="13" fill="${col[(i + j * 2) % 5]}" stroke="#070a12" stroke-width="1"/>`; return c; };
  for (let cx = W * 0.05; cx < W; cx += Math.max(420, W * 0.36)) s += crane(cx, 0.9 + r() * 0.3) + conts(cx + 80, 6);
  return s;
}

export function mountHero(root) {
  const sky = root.querySelector('.hero-scene');
  const strip = root.querySelector('.hero-road');
  sky.innerHTML = heroSky();
  let scene3dCleanup = null, scene3dToken = 0;
  const theme3d = document.documentElement.getAttribute('data-theme') || 'midnight';
  if (theme3d === 'shanghai' || theme3d === 'alpine') {
    const token = ++scene3dToken;
    import('./hero-3d.js').then(({ mount3DScene }) => {
      if (token !== scene3dToken || !sky.isConnected) return;
      return mount3DScene(sky, theme3d);
    }).then(cleanup => {
      if (token !== scene3dToken) { cleanup?.(); return; }
      scene3dCleanup = cleanup;
      sky.classList.add('webgl-ready');
    }).catch(error => console.warn('CN 3D scene unavailable; using vector fallback.', error));
  }
  const H = 400;
  let W = 0, anim = null;

  const build = () => {
    const w = strip.clientWidth, h = strip.clientHeight;
    if (!w || !h) return;
    const nW = Math.round((H * w) / h);
    if (Math.abs(nW - W) < 8) return;
    W = nW;
    const roadY = H - 100;
    strip.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <defs>
        <linearGradient id="cont" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a1a2b"/><stop offset=".55" stop-color="#5c1220"/><stop offset="1" stop-color="#3a0b15"/></linearGradient>
        <linearGradient id="cab" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#27427a"/><stop offset=".5" stop-color="#16294f"/><stop offset="1" stop-color="#0b1426"/></linearGradient>
        <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9fb4dc" stop-opacity=".55"/><stop offset=".5" stop-color="#2a3d66" stop-opacity=".8"/><stop offset="1" stop-color="#0b1426"/></linearGradient>
        <linearGradient id="beam" x1="0" x2="1"><stop offset="0" stop-color="#fff2cc" stop-opacity=".55"/><stop offset="1" stop-color="#fff2cc" stop-opacity="0"/></linearGradient>
        <linearGradient id="road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--road-1)"/><stop offset="1" style="stop-color:var(--road-2)"/></linearGradient>
        <linearGradient id="glowH" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--haze-1)" stop-opacity="0"/><stop offset="1" style="stop-color:var(--haze-1)" stop-opacity=".18"/></linearGradient>
      </defs>
      <rect x="0" y="${roadY - 150}" width="${W}" height="150" fill="url(#glowH)"/>
      <g data-depth="0.6">${skyline(W, H)}</g>
      <rect x="0" y="${roadY - 12}" width="${W}" height="${H - roadY + 12}" fill="url(#road)"/>
      <path d="M0 ${roadY - 12}H${W}" stroke="#c9a96a" stroke-opacity=".35" stroke-width="1.5"/>
      <path d="M0 ${roadY - 6}H${W}" stroke="#2a3350" stroke-width="3" stroke-dasharray="2 22"/>
      <path d="M0 ${roadY + 56}H${W}" stroke="#e8d8b0" stroke-opacity=".28" stroke-width="3" stroke-dasharray="40 40"/>
      <path d="M0 ${H - 6}H${W}" stroke="#c9a96a" stroke-opacity=".2" stroke-width="2"/>
      <g transform="translate(0 ${roadY + 38})"><g class="truck-move-js">${truckSvg()}</g></g>
    </svg>`;
    const truck = strip.querySelector('.truck-move-js');
    anim?.cancel();
    if (reduce()) { truck.setAttribute('transform', `translate(${Math.max(20, W * 0.5 - 240)} 0)`); return; }
    const dur = ((W + 1300) / 52) * 1000;
    anim = truck.animate([{ transform: 'translateX(-780px)' }, { transform: `translateX(${W + 40}px)` }], { duration: dur, iterations: Infinity, delay: -dur * 0.38 });
  };

  build();
  const ro = new ResizeObserver(() => build());
  ro.observe(strip);

  // Параллакс: прокрутка + наклон указателя
  const layers = () => [...root.querySelectorAll('[data-depth]')];
  let sy = 0, px = 0, py = 0, raf = 0;
  const apply = () => {
    raf = 0;
    for (const el of layers()) {
      const d = +el.dataset.depth;
      el.style.transform = `translate(${(px * d * 18).toFixed(1)}px, ${(sy * d * 0.35 + py * d * 10).toFixed(1)}px)`;
    }
    const inner = root.querySelector('.hero-inner');
    if (inner) { inner.style.transform = `translateY(${(sy * 0.12).toFixed(1)}px)`; inner.style.opacity = String(Math.max(0, 1 - sy / 700)); }
  };
  const req = () => { if (!raf) raf = requestAnimationFrame(apply); };
  const onScroll = () => { sy = Math.min(window.scrollY, 900); req(); };
  const onMove = (e) => { px = e.clientX / innerWidth - 0.5; py = e.clientY / innerHeight - 0.5; req(); };
  if (!reduce()) {
    addEventListener('scroll', onScroll, { passive: true });
    if (matchMedia('(hover:hover) and (pointer:fine)').matches) addEventListener('pointermove', onMove, { passive: true });
  }
  return () => { scene3dToken++; scene3dCleanup?.(); ro.disconnect(); anim?.cancel(); removeEventListener('scroll', onScroll); removeEventListener('pointermove', onMove); cancelAnimationFrame(raf); };
}

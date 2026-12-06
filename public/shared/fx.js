// Эффекты атмосферных тем: фоновый слой + лёгкие частицы на canvas.
// • Работает поверх существующей системы тем (html[data-theme]) — ничего не заменяет.
// • Частицы не перехватывают нажатия (pointer-events: none).
// • На телефоне частиц меньше; на скрытой вкладке анимация останавливается.
// • При Reduce Motion и при выключенных эффектах (localStorage cn-fx = off) — только статичный фон.
(function () {
  'use strict';
  var ATM = { chinese: 1, newyear: 1, cosmic: 1, aurora: 1, sakura: 1, cyber: 1 };
  var html = document.documentElement;
  var reduceMq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var bg, cv, ctx, raf = 0, parts = [], extras = [], theme = '', W = 0, H = 0, dpr = 1, last = 0, timer = 0, mobile = false;

  function fxEnabled() { try { return localStorage.getItem('cn-fx') !== 'off'; } catch (e) { return true; } }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  function mount() {
    if (bg) return;
    bg = document.createElement('div');
    bg.className = 'fx-bg';
    bg.setAttribute('aria-hidden', 'true');
    bg.innerHTML = '<i class="fx-l1"></i><i class="fx-l2"></i><i class="fx-l3"></i>';
    cv = document.createElement('canvas');
    cv.className = 'fx-canvas';
    cv.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(cv, document.body.firstChild);
    document.body.insertBefore(bg, document.body.firstChild);
    ctx = cv.getContext('2d');
    addEventListener('resize', resize, { passive: true });
    resize();
  }
  function resize() {
    if (!cv) return;
    mobile = innerWidth < 760;
    dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75);
    W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* ───────── Частицы по темам ───────── */
  var CFG = {
    chinese: {
      count: [34, 18],
      make: function (init) { return { x: rnd(0, W), y: init ? rnd(0, H) : H + 10, r: rnd(.6, 1.9), vy: rnd(.25, .7), vx: rnd(-.15, .15), a: rnd(.35, .9), t: rnd(0, 6) }; },
      step: function (p, k) { p.y -= p.vy * k; p.x += (p.vx + Math.sin((p.t += .02 * k)) * .2) * k; return p.y > -10; },
      draw: function (p) { var a = p.a * (.6 + .4 * Math.sin(p.t * 3)); ctx.fillStyle = 'rgba(255,207,115,' + a + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); },
      // Праздничный фейерверк — изредка, только в верхней части экрана у начала страницы
      extra: function () { if (scrollY < 500 && Math.random() < .9) burst(rnd(W * .12, W * .88), rnd(H * .08, H * .26)); },
      every: [6500, 10500],
    },
    newyear: {
      count: [60, 32],
      make: function (init) { return { x: rnd(0, W), y: init ? rnd(0, H) : -10, r: rnd(.8, 2.6), vy: rnd(.35, 1.05), sway: rnd(.3, 1), t: rnd(0, 6), a: rnd(.45, .95) }; },
      step: function (p, k) { p.y += p.vy * k; p.x += Math.sin((p.t += .012 * k)) * p.sway * .5 * k; return p.y < H + 10; },
      draw: function (p) { ctx.fillStyle = 'rgba(255,255,255,' + p.a + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); },
      // Золотые искры — мерцающие звёздочки
      extra: function () { extras.push({ kind: 'glint', x: rnd(0, W), y: rnd(0, H * .7), life: 0, max: rnd(60, 110) }); },
      every: [900, 1800],
    },
    cosmic: {
      count: [0, 0],
      extra: function () {
        var fromRight = Math.random() < .5, x = fromRight ? rnd(W * .4, W * 1.05) : rnd(-W * .05, W * .6), y = rnd(-20, H * .35);
        extras.push({ kind: 'meteor', x: x, y: y, vx: fromRight ? -rnd(9, 13) : rnd(9, 13), vy: rnd(4, 6), life: 0, max: rnd(38, 60) });
      },
      every: [2800, 6000],
    },
    aurora: {
      count: [14, 8],
      make: function (init) { return { x: rnd(0, W), y: init ? rnd(0, H) : H + 10, r: rnd(.8, 1.8), vy: rnd(.12, .3), t: rnd(0, 6), a: rnd(.25, .6) }; },
      step: function (p, k) { p.y -= p.vy * k; p.x += Math.sin((p.t += .01 * k)) * .25 * k; return p.y > -10; },
      draw: function (p) { ctx.fillStyle = 'rgba(160,255,225,' + p.a + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); },
    },
    sakura: {
      count: [26, 14],
      make: function (init) { return { x: rnd(-W * .2, W), y: init ? rnd(0, H) : rnd(-40, -10), s: rnd(5, 9), vy: rnd(.45, 1.1), vx: rnd(.25, .8), rot: rnd(0, 6.28), vr: rnd(-.03, .03), flip: rnd(0, 6.28), vf: rnd(.02, .05), t: rnd(0, 6) }; },
      step: function (p, k) { p.t += .01 * k; p.y += p.vy * k; p.x += (p.vx + Math.sin(p.t) * .6) * k; p.rot += p.vr * k; p.flip += p.vf * k; return p.y < H + 20 && p.x < W + 40; },
      draw: function (p) {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.abs(Math.cos(p.flip)) * .8 + .2);
        ctx.fillStyle = 'rgba(244,160,185,.85)';
        ctx.beginPath(); ctx.moveTo(0, -p.s); ctx.bezierCurveTo(p.s * .9, -p.s * .6, p.s * .7, p.s * .6, 0, p.s); ctx.bezierCurveTo(-p.s * .7, p.s * .6, -p.s * .9, -p.s * .6, 0, -p.s); ctx.fill();
        ctx.fillStyle = 'rgba(255,230,238,.7)'; ctx.beginPath(); ctx.arc(0, -p.s * .35, p.s * .22, 0, 6.283); ctx.fill();
        ctx.restore();
      },
    },
    cyber: {
      count: [7, 4],
      make: function (init) { var c = Math.random() < .55 ? '34,227,245' : '255,61,147'; return { x: init ? rnd(-200, W) : -rnd(60, 260), y: rnd(0, H), len: rnd(60, 220), v: rnd(3.5, 8), c: c, a: rnd(.25, .55) }; },
      step: function (p, k) { p.x += p.v * k; return p.x - p.len < W; },
      draw: function (p) {
        var g = ctx.createLinearGradient(p.x - p.len, p.y, p.x, p.y);
        g.addColorStop(0, 'rgba(' + p.c + ',0)'); g.addColorStop(1, 'rgba(' + p.c + ',' + p.a + ')');
        ctx.strokeStyle = g; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(p.x - p.len, p.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      },
    },
  };

  function burst(x, y) {
    var n = mobile ? 26 : 40, hue = Math.random() < .5 ? '255,200,110' : '255,95,75';
    for (var i = 0; i < n; i++) {
      var a = (i / n) * 6.283 + rnd(-.1, .1), s = rnd(1.4, 3.2);
      extras.push({ kind: 'spark', x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: rnd(55, 85), c: hue });
    }
  }

  function drawExtras(k) {
    for (var i = extras.length - 1; i >= 0; i--) {
      var e = extras[i]; e.life += k;
      var f = 1 - e.life / e.max;
      if (f <= 0) { extras.splice(i, 1); continue; }
      if (e.kind === 'spark') {
        e.vy += .035 * k; e.vx *= .985; e.vy *= .985; e.x += e.vx * k; e.y += e.vy * k;
        ctx.fillStyle = 'rgba(' + e.c + ',' + (f * .85) + ')'; ctx.beginPath(); ctx.arc(e.x, e.y, 1.5, 0, 6.283); ctx.fill();
      } else if (e.kind === 'meteor') {
        e.x += e.vx * k; e.y += e.vy * k;
        var tx = e.x - e.vx * 7, ty = e.y - e.vy * 7;
        var g = ctx.createLinearGradient(tx, ty, e.x, e.y);
        g.addColorStop(0, 'rgba(200,185,255,0)'); g.addColorStop(1, 'rgba(255,255,255,' + Math.min(1, f * 1.4) + ')');
        ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(e.x, e.y); ctx.stroke();
      } else if (e.kind === 'glint') {
        var a = Math.sin((e.life / e.max) * Math.PI), r = 5 * a;
        ctx.strokeStyle = 'rgba(255,217,138,' + (a * .9) + ')'; ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(e.x - r, e.y); ctx.lineTo(e.x + r, e.y); ctx.moveTo(e.x, e.y - r); ctx.lineTo(e.x, e.y + r); ctx.stroke();
      }
    }
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    var k = Math.min(3, (now - (last || now)) / 16.67); last = now;
    var c = CFG[theme]; if (!c) return;
    ctx.clearRect(0, 0, W, H);
    var want = c.count[mobile ? 1 : 0];
    while (parts.length < want) parts.push(c.make(false));
    for (var i = parts.length - 1; i >= 0; i--) { var p = parts[i]; if (!c.step(p, k)) { parts[i] = c.make(false); continue; } c.draw(p); }
    drawExtras(k);
  }

  function scheduleExtra() {
    clearTimeout(timer);
    var c = CFG[theme]; if (!c || !c.extra) return;
    timer = setTimeout(function () { if (!document.hidden) c.extra(); scheduleExtra(); }, rnd(c.every ? c.every[0] : 3000, c.every ? c.every[1] : 6000));
  }

  function stop() { cancelAnimationFrame(raf); raf = 0; clearTimeout(timer); parts = []; extras = []; if (ctx) ctx.clearRect(0, 0, W, H); }

  function apply() {
    var t = html.getAttribute('data-theme') || 'midnight';
    var atm = !!ATM[t];
    var on = atm && fxEnabled();
    if (on) html.setAttribute('data-fx', ''); else html.removeAttribute('data-fx');
    if (atm) mount();
    var moving = on && !reduceMq.matches;
    if (!moving) { stop(); theme = ''; return; }
    if (theme !== t) {
      stop(); theme = t; last = 0;
      var c = CFG[t], n = c.count[mobile ? 1 : 0];
      for (var i = 0; i < n; i++) parts.push(c.make(true));
      if (t === 'chinese') setTimeout(function () { if (theme === 'chinese' && scrollY < 500) burst(W * .7, H * .18); }, 1200);
    }
    if (!raf && !document.hidden) { raf = requestAnimationFrame(loop); scheduleExtra(); }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; clearTimeout(timer); }
    else if (theme) { last = 0; raf = requestAnimationFrame(loop); scheduleExtra(); }
  });
  if (reduceMq.addEventListener) reduceMq.addEventListener('change', apply);
  new MutationObserver(apply).observe(html, { attributes: true, attributeFilter: ['data-theme'] });
  addEventListener('storage', function (e) { if (e.key === 'cn-theme' || e.key === 'cn-fx') { try { var v = localStorage.getItem('cn-theme'); if (v) html.setAttribute('data-theme', v); } catch (x) {} apply(); } });
  window.CNFX = { apply: apply, enabled: fxEnabled, set: function (on) { try { localStorage.setItem('cn-fx', on ? 'on' : 'off'); } catch (e) {} apply(); } };

  if (document.body) apply(); else document.addEventListener('DOMContentLoaded', apply);
})();

// Обложки уроков 6–8 в стиле обложек автора (1–5). Рендер через Playwright.
// Результат: public/assets/img/source/cover-06..08.jpg → затем npm run images
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const font = (f) => `data:font/woff2;base64,${readFileSync(new URL(`../public/assets/fonts/${f}`, import.meta.url)).toString('base64')}`;
const css = `
@font-face{font-family:M;font-weight:800;src:url(${font('manrope-cyrillic-800-normal.woff2')})}
@font-face{font-family:M2;font-weight:800;src:url(${font('manrope-latin-800-normal.woff2')})}
@font-face{font-family:D;font-weight:700;src:url(${font('noto-serif-sc-deco.woff2')})}
*{margin:0;box-sizing:border-box}body{width:1254px;height:643px;overflow:hidden;font-family:M2,M,sans-serif}
.c{position:relative;width:100%;height:100%;overflow:hidden}
.num{position:absolute;left:70px;top:44px;font:800 250px/1 M2,M;letter-spacing:-6px;color:#fff;text-shadow:0 0 30px var(--g),0 0 70px var(--g),0 0 2px #fff}
.urok{position:absolute;left:60px;top:338px;width:610px;display:flex;align-items:center;gap:26px;font:800 46px/1 M;letter-spacing:8px;color:var(--u)}
.urok i{flex:1;height:4px;border-radius:4px;background:linear-gradient(90deg,transparent,var(--u))}.urok i:last-child{background:linear-gradient(90deg,var(--u),transparent)}
.t{position:absolute;left:60px;top:410px;width:660px;font:800 var(--ts,118px)/1.02 M;letter-spacing:-2px;color:#fff;text-shadow:0 6px 30px rgba(0,0,0,.4)}
.tile{position:absolute;right:70px;top:90px;width:430px;height:430px;border-radius:92px;transform:perspective(900px) rotateY(-14deg) rotateX(4deg);box-shadow:30px 40px 80px rgba(0,0,0,.55),inset 0 3px 0 rgba(255,255,255,.35),inset 0 -14px 30px rgba(0,0,0,.35);display:grid;place-items:center}
.refl{position:absolute;right:70px;top:540px;width:430px;height:90px;border-radius:50%;filter:blur(24px);opacity:.6}
.arc{position:absolute;left:-40px;top:-40px;width:420px;height:300px;border-top:3px solid rgba(255,220,150,.55);border-radius:50%;transform:rotate(-12deg)}
`;
const covers = [
  { n: '06', t: 'МАРШРУТ', bg: 'radial-gradient(60% 80% at 75% 45%,#3a2c12 0%,transparent 60%),linear-gradient(120deg,#060b18 0%,#0c1a3a 45%,#3b2a10 100%)', g: '#e3b04b', u: '#e8c27a',
    tile: 'linear-gradient(145deg,#e9cf8f,#b8893c)', refl: '#c9a96a',
    icon: `<svg viewBox="0 0 200 200" width="300" height="300"><path d="M40 150 C 70 150, 60 95, 100 95 S 130 50, 160 48" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-dasharray="2 22"/><g fill="#fff"><path d="M40 112c-13 0-22 10-22 22 0 16 22 34 22 34s22-18 22-34c0-12-9-22-22-22z"/><path d="M160 18c-13 0-22 10-22 22 0 16 22 34 22 34s22-18 22-34c0-12-9-22-22-22z"/></g><circle cx="40" cy="134" r="8" fill="#b8893c"/><circle cx="160" cy="40" r="8" fill="#b8893c"/></svg>` },
  { n: '07', t: 'НАКЛАДНАЯ', ts: '98px', bg: 'radial-gradient(60% 80% at 75% 45%,#5a1424 0%,transparent 60%),linear-gradient(120deg,#0a0710 0%,#2a0a14 50%,#7a1a2b 100%)', g: '#ff9a6a', u: '#f0c38a',
    tile: 'linear-gradient(145deg,#c43a52,#7a1a2b)', refl: '#a32a40',
    icon: `<svg viewBox="0 0 200 200" width="290" height="290" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"><path d="M120 22H56a14 14 0 0 0-14 14v128a14 14 0 0 0 14 14h88a14 14 0 0 0 14-14V60z" fill="rgba(255,255,255,.12)"/><path d="M120 22v38h38"/><path d="M68 92h64M68 118h64M68 144h36"/><path d="m118 146 12 12 24-28" stroke-width="12"/></svg>` },
  { n: '08', t: 'ИТОГИ', bg: 'radial-gradient(55% 80% at 76% 45%,#5b4a22 0%,transparent 60%),linear-gradient(120deg,#07090f 0%,#14213d 50%,#6b5426 100%)', g: '#f5d58a', u: '#f2dca6',
    tile: 'linear-gradient(145deg,#f6e7c1,#c9a96a)', refl: '#e8d8b0',
    icon: `<div style="font:700 190px/1 D;color:#5c4415;text-shadow:0 2px 0 rgba(255,255,255,.4)">完</div>` },
];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1254, height: 643 } });
for (const c of covers) {
  await page.setContent(`<style>${css}</style><div class="c" style="background:${c.bg};--g:${c.g};--u:${c.u};${c.ts ? `--ts:${c.ts}` : ''}">
    <div class="arc"></div><div class="num">${c.n}</div><div class="urok"><i></i>УРОК<i></i></div><div class="t">${c.t}</div>
    <div class="refl" style="background:${c.refl}"></div><div class="tile" style="background:${c.tile}">${c.icon}</div></div>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `public/assets/img/source/cover-${c.n}.jpg`, type: 'jpeg', quality: 92 });
  console.log('✓ cover', c.n);
}
await browser.close();

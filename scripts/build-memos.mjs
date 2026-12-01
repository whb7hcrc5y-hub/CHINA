// Генерация PDF-памяток из HTML-шаблона сайта (тот же дизайн, что на странице памятки).
// Запуск после изменения памяток в content/lessons/*.js:  npm run memos:pdf
// Результат: public/assets/memos/memo-01.pdf … memo-08.pdf
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { serve } from './serve.mjs';
import { LESSONS } from '../public/content/lessons/index.js';

const PORT = 8097;
const srv = await serve(PORT);
mkdirSync('public/assets/memos', { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 900, height: 1200 } });
await ctx.addInitScript(() => { try { localStorage.setItem('cn-course-v1', JSON.stringify({ prompted: true })); } catch {} });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.error('Ошибка страницы:', e.message));
for (const L of LESSONS) {
  const n = String(L.n).padStart(2, '0');
  await page.goto(`http://localhost:${PORT}/#/memo/${L.n}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.emulateMedia({ media: 'print' });
  await page.setViewportSize({ width: 794, height: 1123 });
  // Памятка — одна страница A4: при необходимости аккуратно уменьшаем масштаб (не меньше 0.6)
  const h = await page.evaluate(() => document.querySelector('.memo-doc').getBoundingClientRect().height);
  // Короткая памятка — одна страница A4 (с лёгким уменьшением при необходимости); подробная — несколько страниц без уменьшения
  const scale = h <= 1123 / 0.62 ? Math.min(1, (1123 - 4) / h) : 1;
  await page.pdf({ path: `public/assets/memos/memo-${n}.pdf`, format: 'A4', printBackground: true, scale, margin: { top: '0', bottom: '0', left: '0', right: '0' } });
  await page.setViewportSize({ width: 900, height: 1200 });
  await page.emulateMedia({ media: 'screen' });
  console.log(`✓ memo-${n}.pdf — ${L.memo.title.join(' ')} (масштаб ${scale.toFixed(2)}, высота ${Math.round(h)}px)`);
}
await browser.close();
srv.close();

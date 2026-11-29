// Автопроверка: все страницы на телефоне и компьютере — ошибки JS, битые ссылки,
// горизонтальная прокрутка, работа чек-листов, прогресса, поиска, ползунка маршрута.
// Запуск: npm run check
import { chromium, devices } from 'playwright';
import { existsSync } from 'node:fs';
import { serve } from './serve.mjs';
import { LESSONS } from '../public/content/lessons/index.js';

const PORT = 8096, BASE = `http://localhost:${PORT}/`;
const srv = await serve(PORT);
const browser = await chromium.launch();
let fails = 0;
const fail = (m) => { fails++; console.log('  ✗', m); };
const routes = ['#/', '#/lessons', '#/search?q=адрес', ...LESSONS.flatMap((l) => [`#/lesson/${l.n}`, `#/memo/${l.n}`])];

for (const [name, opts] of [['телефон', { ...devices['iPhone 13'] }], ['планшет', { viewport: { width: 820, height: 1180 } }], ['компьютер', { viewport: { width: 1440, height: 900 } }]]) {
  console.log(`\n▶ ${name}`);
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', 1); localStorage.setItem('cn-course-v1', JSON.stringify({ prompted: true })); } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  p.on('response', (r) => r.status() >= 400 && errs.push(`${r.status()} ${r.url()}`));
  const hrefs = new Set();
  for (const r of routes) {
    await p.goto(BASE + r, { waitUntil: 'networkidle' });
    await p.waitForTimeout(250);
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (ov > 1) fail(`${r}: горизонтальная прокрутка ${ov}px`);
    (await p.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href')))).forEach((h) => hrefs.add(h));
    const small = await p.$$eval('button, a.btn, .bottombar a', (els) => els.filter((e) => e.offsetParent && e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 36 && !e.closest('.chips,.wb-f,.link-btn')).length);
    if (name === 'телефон' && small) console.log(`  · ${r}: мелких кнопок ${small}`);
  }
  for (const h of hrefs) {
    if (h.startsWith('#/')) {
      const m = h.match(/^#\/(lesson|memo)\/(\d+)(?:\/([\w-]+))?/);
      if (m) {
        const L = LESSONS.find((l) => l.n === +m[2]);
        if (!L) fail(`ссылка на несуществующий урок ${h}`);
        else if (m[3] && !L.sections.some((s) => s.id === m[3])) fail(`ссылка на несуществующий раздел ${h}`);
      }
    } else if (h.startsWith('/')) {
      if (!h.startsWith('/api/') && !existsSync('public' + h.split('?')[0])) fail(`нет файла ${h}`);
    } else if (!h.startsWith('#') && !h.startsWith('http')) fail(`странная ссылка ${h}`);
  }
  // Интерактив
  await p.goto(BASE + '#/lesson/1', { waitUntil: 'networkidle' });
  const box = p.locator('[data-cl="l1-security"] label').first();
  await box.scrollIntoViewIfNeeded(); await box.click();
  await p.locator('.complete [data-done]').click();
  await p.reload({ waitUntil: 'networkidle' });
  if (!(await p.locator('[data-cl="l1-security"] input').first().isChecked())) fail('чек-лист не сохранился после перезагрузки');
  if (!(await p.locator('.complete.is-done').count())) fail('отметка урока не сохранилась');
  await p.goto(BASE + '#/lesson/6', { waitUntil: 'networkidle' });
  const sl = p.locator('.slider'); await sl.scrollIntoViewIfNeeded();
  const bb = await sl.boundingBox();
  await p.mouse.click(bb.x + bb.width * 0.75, bb.y + bb.height / 2);
  const pct = +(await p.locator('[data-pct]').textContent());
  if (pct < 70 || pct > 80) fail(`ползунок маршрута: ожидалось ~75%, получено ${pct}`);
  await p.locator('[data-play]').click(); await p.waitForTimeout(1200);
  const pct2 = +(await p.locator('[data-pct]').textContent());
  if (!(pct2 > pct)) fail('кнопка «Запустить маршрут» не двигает груз');
  await p.locator('[data-play]').click();
  await p.goto(BASE + '#/search?q=видео склада', { waitUntil: 'networkidle' });
  if (!(await p.locator('.sr li').count())) fail('поиск ничего не нашёл');
  await p.goto(BASE + '#/lesson/7', { waitUntil: 'networkidle' });
  await p.locator('.wb-f[data-f="places"]').click();
  if (!(await p.locator('.wb-explain h4').textContent()).includes('мест')) fail('накладная: пояснение поля не открылось');
  await p.goto(BASE + '#/lesson/2', { waitUntil: 'networkidle' });
  await p.locator('[data-calc] [name=rate]').fill('3');
  if (!(await p.locator('[data-o=bill]').textContent()).includes('≈')) fail('калькулятор не считает стоимость');
  await p.goto(BASE + '#/', { waitUntil: 'networkidle' });
  await p.locator('[data-start]').click();
  if (await p.locator('#drawer').isHidden()) fail('«Начать обучение» не открывает содержание');
  if (errs.length) errs.forEach((e) => fail('ошибка: ' + e)); else console.log('  ✓ ошибок JS и 404 нет');
  await ctx.close();
}
await browser.close(); srv.close();
console.log(fails ? `\n✗ Найдено проблем: ${fails}` : '\n✓ Все проверки пройдены');
process.exit(fails ? 1 : 0);

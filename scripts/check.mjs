// Автопроверка: все страницы на телефоне и компьютере — ошибки JS, битые ссылки,
// горизонтальная прокрутка, работа чек-листов, прогресса, поиска, ползунка маршрута.
// Запуск: npm run check
import { chromium, devices } from 'playwright';
import { existsSync } from 'node:fs';
import { LESSONS } from '../public/content/lessons/index.js';
process.env.CN_LOCAL_DB = 'memory';
process.env.SESSION_SECRET = 'check-secret-'.padEnd(48, 'z');
process.env.ADMIN_PASSWORD = 'check-admin-password';
process.env.CN_DEV_RATES = '1';
const { start } = await import('./dev.mjs');

const PORT = 8096, BASE = `http://localhost:${PORT}/`;
const srv = await start(PORT);
let userN = 0;
const browser = await chromium.launch();
let fails = 0;
const fail = (m) => { fails++; console.log('  ✗', m); };
const routes = ['#/', '#/lessons', '#/search?q=адрес', ...LESSONS.flatMap((l) => [`#/lesson/${l.n}`, `#/memo/${l.n}`])];

for (const [name, opts] of [['телефон', { ...devices['iPhone 13'] }], ['планшет', { viewport: { width: 820, height: 1180 } }], ['компьютер', { viewport: { width: 1440, height: 900 } }]]) {
  console.log(`\n▶ ${name}`);
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', 1); localStorage.setItem('cn-course-v1', JSON.stringify({ prompted: true })); localStorage.setItem('cn-tour-done', 'done'); } });
  const p = await ctx.newPage();
  // Сценарий ученика через настоящие формы: админ создаёт код → ученик активирует его
  const adm = await ctx.request.post(BASE + 'api/admin/login', { data: { password: process.env.ADMIN_PASSWORD } });
  if (!adm.ok()) fail('вход администратора');
  const code = (await (await ctx.request.post(BASE + 'api/admin/codes', { data: { days: 30, buyer: 'Проверка' } })).json()).codes[0].code;
  await p.goto(BASE + '#/lesson/3', { waitUntil: 'networkidle' });
  if (!p.url().includes('/login/')) fail('без входа нет перенаправления на страницу входа');
  await p.click('#t-reg');
  await p.fill('#f-reg [name=code]', code.replace(/-/g, '').toLowerCase());
  await p.fill('#f-reg [name=name]', 'Ученик');
  await p.fill('#f-reg [name=email]', `student${++userN}@check.by`);
  await p.fill('#f-reg [name=password]', 'student-pass-1');
  await p.click('#f-reg [type=submit]');
  await p.waitForURL((u) => !new URL(u).pathname.startsWith('/login'), { timeout: 15000 }).catch(() => fail('после активации кода нет перехода в кабинет'));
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
  await p.goto(BASE + '#/lesson/7', { waitUntil: 'networkidle' });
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
  await p.goto(BASE + '#/lesson/6', { waitUntil: 'networkidle' });
  await p.locator('[data-f="c-qty"]').click();
  if (!(await p.locator('.wb-explain h4').textContent()).includes('Кол-во')) fail('накладная: пояснение столбца не открылось');
  if ((await p.locator('.wb-table tbody tr:visible').count()) !== 8) fail('опись: свёрнутый вид должен показывать 8 строк');
  await p.locator('[data-wb-toggle]').click();
  if ((await p.locator('.wb-table tbody tr:visible').count()) !== 31) fail('опись: должно открыться 31 строка');
  if (!(await p.locator('.lhero h1').textContent()).includes('Накладная')) fail('урок 6 должен быть «Накладная»');
  await p.goto(BASE + '#/lesson/7', { waitUntil: 'networkidle' });
  if (!(await p.locator('.lhero h1').textContent()).includes('Маршрут')) fail('урок 7 должен быть «Маршрут»');
  await p.goto(BASE + '#/lesson/2', { waitUntil: 'networkidle' });
  await p.locator('[data-calc] [name=rate]').fill('3');
  if (!(await p.locator('[data-o=bill]').textContent()).includes('≈')) fail('калькулятор не считает стоимость');
  // Кнопка «Скачать памятку» у видео каждого урока: скачивается PDF нужного урока
  if (name === 'телефон') {
    const { execFileSync } = await import('node:child_process');
    for (const L of LESSONS) {
      await p.goto(BASE + `#/lesson/${L.n}`, { waitUntil: 'networkidle' });
      const tg = await p.$eval('.vpanel a.tg-video', (a) => a.href).catch(() => '');
      if (tg !== 'https://t.me/+ptNwEiGDnXBkNWRi') fail(`урок ${L.n}: нет ссылки на Telegram-канал с видео`);
      const btn = p.locator('.vpanel [data-memo-dl]');
      if (!(await btn.isVisible())) { fail(`урок ${L.n}: нет кнопки «Скачать памятку» у видео`); continue; }
      const [dl] = await Promise.all([p.waitForEvent('download'), btn.click()]);
      const file = await dl.path();
      const head = (await import('node:fs')).readFileSync(file).subarray(0, 5).toString();
      let text = '';
      try { text = execFileSync('pdftotext', [file, '-'], { encoding: 'utf8' }); } catch {}
      const want = `ПАМЯТКА К УРОКУ ${L.n}`;
      if (head !== '%PDF-') fail(`урок ${L.n}: скачанный файл не PDF`);
      else if (text && !text.toUpperCase().includes(want)) fail(`урок ${L.n}: скачалась памятка другого урока`);
      else console.log(`  ✓ урок ${L.n}: «${dl.suggestedFilename()}» — PDF своего урока`);
    }
    await p.goto(BASE + '#/lesson/1', { waitUntil: 'networkidle' });
    const apps = await p.$$eval('.vp-apps a', (as) => as.map((a) => a.href));
    if (apps.length !== 2 || !apps.some((h) => h.includes('apps.apple.com/app/id414478124')) || !apps.some((h) => h.includes('play.google.com/store/apps/details?id=com.tencent.mm'))) fail('урок 1: ссылки на WeChat не найдены под видео');
    else console.log('  ✓ урок 1: ссылки App Store и Google Play под видео');
    const chat = await p.$eval('a[href*="t.me/+Sd2Wskva3zVjY2Ri"]', (a) => a.href).catch(() => '');
    if (!chat.includes('t.me/+Sd2Wskva3zVjY2Ri')) fail('ссылка на общий чат курса не найдена'); else console.log('  ✓ ссылка на общий чат курса');
    // Без входа памятка не скачивается
    const anon = await browser.newContext();
    const r = await anon.request.get(BASE + 'assets/memos/memo-02.pdf');
    if (r.status() !== 401) fail(`памятка доступна без входа (${r.status()})`); else console.log('  ✓ без входа PDF-памятки недоступны (401)');
    await anon.close();
  }
  await p.goto(BASE + '#/', { waitUntil: 'networkidle' });
  // Интерактивная карта доставки Китай → Москва → Беларусь
  await p.waitForSelector('.dm-pt', { timeout: 8000 });
  if ((await p.locator('.dm-pt').count()) !== 3) fail('карта доставки: должно быть 3 точки');
  await p.locator('.dm-pt[data-pt="2"] .dm-pt-hit').click();
  await p.waitForTimeout(300);
  const dmTitle = (await p.locator('.dmap-card h3').textContent()) || '';
  if (!dmTitle.includes('Беларусь')) fail(`карта доставки: точка не переключилась (${dmTitle})`);
  if ((await p.locator('.dmc-steps li').count()) !== 3) fail('карта доставки: нет шагов в карточке');
  else if (name === 'телефон') console.log('  ✓ интерактивная карта доставки: 3 точки, карточки переключаются');
  // Часы и счётчик времени
  const clock = (await p.locator('.tc-time').first().textContent()) || '';
  if (!/^\d{2}:\d{2}:\d{2}$/.test(clock)) fail(`часы показывают неверный формат (${clock})`);
  const ses1 = await p.locator('.tc-ses').first().textContent();
  await p.waitForTimeout(2300);
  const ses2 = await p.locator('.tc-ses').first().textContent();
  if (!(ses2 > ses1)) fail('счётчик времени текущего посещения не растёт');
  const totBefore = await p.locator('.tc-tot').first().textContent();
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
  const totAfter = await p.locator('.tc-tot').first().textContent();
  if (totAfter < totBefore) fail('суммарное время сбросилось после перезагрузки');
  else if (name === 'телефон') console.log('  ✓ часы идут, время посещения растёт и сохраняется после перезагрузки');

  await p.locator('[data-start]').click();
  if (await p.locator('#drawer').isHidden()) fail('«Начать обучение» не открывает содержание');
  if (errs.length) errs.forEach((e) => fail('ошибка: ' + e)); else console.log('  ✓ ошибок JS и 404 нет');
  await ctx.close();
}
// Калькуляторы и уведомление об обновлениях (телефон)
{
  console.log('\n▶ калькуляторы и обновления');
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('y')) { sessionStorage.setItem('y', 1); localStorage.setItem('cn-course-v1', JSON.stringify({ prompted: true, visited: { 1: 1 } })); } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await ctx.request.post(BASE + 'api/admin/login', { data: { password: process.env.ADMIN_PASSWORD } });
  const code = (await (await ctx.request.post(BASE + 'api/admin/codes', { data: { days: 30 } })).json()).codes[0].code;
  await ctx.request.post(BASE + 'api/register', { data: { code, name: 'Калькулятор', email: 'calc@check.by', password: 'calc-pass-1' } });
  // уведомление о версии: показывается вернувшемуся ученику
  await p.goto(BASE + '#/', { waitUntil: 'networkidle' }); await p.waitForTimeout(2600);
  const t1 = await p.locator('#toast').textContent();
  if (!/Сайт обновлён/.test(t1 || '')) fail('уведомление об обновлении не показано'); else console.log('  ✓ уведомление «Сайт обновлён!» показано');
  await p.locator('#toast button', { hasText: 'Посмотреть обновления' }).click();
  if (!(await p.locator('#updatesDlg .upd').count())) fail('список изменений не открылся'); else console.log('  ✓ «Посмотреть обновления» открывает список изменений');
  await p.locator('#updatesDlg .drawer-head [data-close]').click();
  await p.evaluate(() => sessionStorage.clear()); await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(2600);
  if (/Сайт обновлён/.test((await p.locator('#toast').textContent()) || '') && !(await p.locator('#toast').isHidden())) fail('уведомление повторилось для той же версии'); else console.log('  ✓ для той же версии уведомление не повторяется');
  await ctx.request.post(BASE + 'api/admin/updates', { data: { version: '99.0', date: '2099-01-01', title: 'Проверка', items: 'Новая версия' } });
  await p.evaluate(() => sessionStorage.clear()); await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(2600);
  if (!/Сайт обновлён/.test((await p.locator('#toast').textContent()) || '')) fail('нет уведомления о следующей версии'); else console.log('  ✓ при следующей версии уведомление появляется снова');
  await p.locator('#toast button', { hasText: 'Позже' }).click();
  // вход сохраняется без повторного кода
  await p.goto(BASE + 'account/', { waitUntil: 'networkidle' });
  if (p.url().includes('/login')) fail('сессия потеряна'); else console.log('  ✓ ученик остаётся в аккаунте без повторного ввода кода');
  // калькуляторы: основной маршрут по умолчанию — Китай → Москва → Беларусь
  await p.goto(BASE + '#/calc', { waitUntil: 'networkidle' });
  const activeTitle = (await p.locator('.calc-pick.active b').textContent().catch(() => '')) || '';
  if (!activeTitle.includes('Беларусь')) fail(`по умолчанию должен открываться основной маршрут (Беларусь), открыт: ${activeTitle}`);
  else console.log('  ✓ по умолчанию открывается основной маршрут Китай → Москва → Беларусь');
  for (const route of ['by', 'msk']) {
    await p.goto(BASE + `#/calc/${route}`, { waitUntil: 'networkidle' });
    await p.fill('[name=totalWeight]', '10'); await p.fill('.ci-card [name=price]', '100'); await p.selectOption('.ci-card [name=currency]', 'CNY'); await p.fill('.ci-card [name=weight]', '2');
    // тестовые курсы: USD 2,9, RUB 0,036, CNY 0,4 BYN
    const party = 3 * 10 * 2.9 + 200 * 0.036 + (route === 'by' ? 16 + 1.7 * 10 : 0);
    const want = (100 * 0.4 + (party / 10) * 2).toFixed(2).replace('.', ',');
    await p.click('.calc-go');
    await p.waitForSelector('.cr-total b', { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(900); // даём анимации «набега» числа завершиться
    const txt = (await p.locator('.cr-total b').textContent().catch(() => '')) || '';
    if (!txt.includes(want)) fail(`калькулятор ${route}: ожидалось ${want}, получено ${txt}`); else console.log(`  ✓ калькулятор ${route === 'msk' ? 'Китай → Москва' : 'Китай → Москва → Беларусь'}: ${txt.trim()} BYN — совпадает с ручным расчётом`);
    if (route === 'by' && (await p.locator('.cr-legs .cr-leg').count()) < 3) fail('нет разбивки доставки по участкам (Китай→Москва / Москва→Беларусь)');
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (ov > 1) fail(`калькулятор ${route}: горизонтальная прокрутка`);
  }
  // быстрый калькулятор «Стоимость товара»
  await p.goto(BASE + '#/calc/item', { waitUntil: 'networkidle' });
  await p.fill('.item-calc [name=price]', '100'); await p.selectOption('.item-calc [name=currency]', 'CNY'); await p.fill('.item-calc [name=qty]', '2');
  await p.waitForSelector('.item-res .cr-total b', { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(900); // анимация «набега» числа
  const itemTxt = (await p.locator('.item-res .cr-total b').textContent().catch(() => '')) || '';
  if (!itemTxt.includes('80,00')) fail(`быстрый калькулятор «Стоимость товара»: ожидалось 80,00, получено ${itemTxt}`); else console.log('  ✓ «Стоимость товара»: 100 CNY × 2 × 0,4 = 80,00 BYN');
  // ── Приветствие и экскурсия первого запуска ──
  await p.goto(BASE, { waitUntil: 'networkidle' });
  await p.evaluate(() => sessionStorage.setItem('cn-welcome', '1'));
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(2600);
  if (!(await p.locator('.cnw-offer:visible').count())) fail('после первой активации не показано приглашение на экскурсию');
  else console.log('  ✓ после первой активации показывается приветствие и предложение экскурсии');
  await p.click('.cnw-offer [data-start]');
  await p.waitForSelector('.cn-welcome', { state: 'detached' }).catch(() => {});
  await p.waitForSelector('.cnt-card', { timeout: 5000 }); await p.waitForTimeout(400);
  for (let s = 1; s <= 5; s++) {
    await p.waitForTimeout(400);
    const box = await p.locator('.cnt-ring').boundingBox().catch(() => null);
    if (!box || box.width < 10 || box.height < 10) fail(`экскурсия шаг ${s}: подсветка не попала на элемент`);
    if (s < 5) await p.click('.cnt-card [data-next]');
  }
  console.log('  ✓ все 5 шагов экскурсии подсветили реальные элементы');
  await p.click('.cnt-card [data-next]'); await p.waitForTimeout(300);
  if (!(await p.locator('.cnt-final:visible').count())) fail('нет финального экрана экскурсии');
  await p.click('.cnt-final [data-done]'); await p.waitForTimeout(300);
  if (await p.locator('.cn-tour').count()) fail('экскурсия не закрылась после завершения');
  const flag = await (await ctx.request.get(BASE + 'api/me')).json();
  if (flag.user?.flags?.tour !== 'done') fail('флаг прохождения экскурсии не сохранён в аккаунте');
  else console.log('  ✓ экскурсия завершается и сохраняется в аккаунте');
  // повторная загрузка без флага cn-welcome — экскурсия не навязывается
  await p.goto(BASE, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  if (await p.locator('.cn-welcome, .cn-tour').count()) fail('экскурсия навязывается при обычном входе');
  else console.log('  ✓ при обычном входе экскурсия не показывается');
  // ручной запуск из настроек
  await p.click('#settingsBtnBottom'); await p.waitForTimeout(300);
  await p.click('[data-start-tour]'); await p.waitForTimeout(500);
  if (!(await p.locator('.cn-tour .cnt-card:visible').count())) fail('экскурсия не запускается из настроек');
  else console.log('  ✓ экскурсию можно запустить вручную из настроек');
  await p.click('.cnt-card [data-skip]'); await p.waitForTimeout(200);
  // большой предпросмотр темы не меняет текущую тему, пока не нажата «Применить»
  const before = await p.evaluate(() => document.documentElement.getAttribute('data-theme'));
  await p.click('#settingsBtnBottom'); await p.waitForTimeout(300);
  await p.locator('[data-zoom-theme="cyber"]').click(); await p.waitForTimeout(300);
  if (!(await p.locator('.tprev-panel:visible').count())) fail('большой предпросмотр темы не открылся');
  if ((await p.evaluate(() => document.documentElement.getAttribute('data-theme'))) !== before) fail('предпросмотр изменил тему до нажатия «Применить»');
  else console.log('  ✓ предпросмотр темы не меняет оформление, пока не нажата «Применить»');
  await p.click('.tprev [data-apply]'); await p.waitForTimeout(300);
  if ((await p.evaluate(() => document.documentElement.getAttribute('data-theme'))) !== 'cyber') fail('«Применить» не сменил тему');
  else console.log('  ✓ кнопка «Применить» в предпросмотре меняет тему');

  if (errs.length) errs.forEach((e) => fail('ошибка: ' + e)); else console.log('  ✓ ошибок JS нет');
  await ctx.close();
}

// Темы оформления: каждая тема на телефоне — без ошибок и с читаемым текстом
{
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  await ctx.request.post(BASE + 'api/admin/login', { data: { password: process.env.ADMIN_PASSWORD } });
  const code = (await (await ctx.request.post(BASE + 'api/admin/codes', { data: { days: 30 } })).json()).codes[0].code;
  await ctx.request.post(BASE + 'api/register', { data: { code, name: 'Темы', email: 'themes@check.by', password: 'theme-pass-1' } });
  console.log('\n▶ темы');
  for (const th of ['premium', 'chinamodern', 'minimal', 'future', 'midnight', 'ivory', 'burgundy', 'graphite', 'chinese', 'newyear', 'cosmic', 'aurora', 'sakura', 'cyber']) {
    await p.goto(BASE + '#/lesson/2', { waitUntil: 'networkidle' });
    await p.evaluate((t) => { localStorage.setItem('cn-theme', t); }, th);
    await p.reload({ waitUntil: 'networkidle' });
    const res = await p.evaluate(() => {
      const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const bg = getComputedStyle(document.body).backgroundColor;
      const out = {};
      for (const sel of ['.lsec p', '.lhero h1', '.toc a', '.callout div', '.muted', '.btn-contents']) { const el = document.querySelector(sel); if (el) out[sel] = +ratio(getComputedStyle(el).color, bg).toFixed(2); }
      return { theme: document.documentElement.dataset.theme, out };
    });
    const low = Object.entries(res.out).filter(([, v]) => v < 4.5);
    if (res.theme !== th) fail(`тема ${th} не применилась`);
    low.length ? low.forEach(([k, v]) => fail(`${th}: низкий контраст ${k} = ${v}`)) : console.log(`  ✓ ${th}: контраст текста ≥ 4.5 (${Object.values(res.out).map((v) => v.toFixed(1)).join(', ')})`);
  }
  await ctx.close();
}
await browser.close(); srv.close();
console.log(fails ? `\n✗ Найдено проблем: ${fails}` : '\n✓ Все проверки пройдены');
process.exit(fails ? 1 : 0);

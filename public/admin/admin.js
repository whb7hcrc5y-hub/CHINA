// Админ-панель. Все данные и действия — через серверный API /api/admin/*
// (доступ только с cookie администратора). Здесь нет ни паролей, ни ключей.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const date = (t) => (t ? new Date(t).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
  const dt = (t) => (t ? new Date(t).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
  const L = { new: 'Не активирован', active: 'Активирован', expired: 'Истёк', unused_expired: 'Не активирован · срок истёк', blocked: 'Заблокирован', revoked: 'Отозван' };
  const UL = { active: 'Активен', expired: 'Срок истёк', blocked: 'Заблокирован', revoked: 'Отозван' };
  const badge = (s, map = L) => `<span class="badge b-${esc(s)}">${esc(map[s] || s)}</span>`;
  let data = { codes: [], users: [] }, view = 'codes';

  const api = async (url, body) => {
    const res = await fetch(url, body ? { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { credentials: 'same-origin' });
    let d = {}; try { d = await res.json(); } catch {}
    if (res.status === 401 && url !== '/api/admin/login') showLogin();
    return { res, d };
  };
  const showLogin = () => { $('#appView').hidden = true; $('#loginView').hidden = false; };
  const showApp = () => { $('#loginView').hidden = true; $('#appView').hidden = false; };

  /* ───── Вход ───── */
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = e.target.querySelector('.msg'); msg.textContent = '';
    const { res, d } = await api('/api/admin/login', { password: e.target.password.value });
    if (res.ok && d.ok) { e.target.reset(); showApp(); load(); loadUpdates(); loadRefs(); loadTariffs(); } else msg.textContent = d.message || 'Ошибка входа.';
  });
  $('#logout').addEventListener('click', async () => { await api('/api/admin/logout', {}); showLogin(); });
  $('#reload').addEventListener('click', () => load());

  /* ───── Данные ───── */
  async function load() {
    const { res, d } = await api('/api/admin/data');
    if (!res.ok) { if (res.status !== 401) $('#list').innerHTML = `<div class="empty">${esc(d.message || 'Ошибка загрузки')}</div>`; return; }
    data = d; renderStats(); render();
  }
  function renderStats() {
    const c = data.codes, u = data.users;
    const n = (f) => c.filter(f).length;
    $('#stats').innerHTML = [
      [c.length, 'кодов создано'], [n((x) => x.state === 'new'), 'ждут активации'],
      [u.filter((x) => x.state === 'active').length, 'активных учеников'], [u.filter((x) => x.state === 'expired').length, 'с истёкшим доступом'],
      [u.filter((x) => x.state === 'blocked' || x.state === 'revoked').length, 'заблокировано / отозвано'],
    ].map(([v, l]) => `<div><b>${v}</b><small>${l}</small></div>`).join('');
  }
  const match = (q, ...f) => !q || f.some((x) => String(x || '').toLowerCase().includes(q));

  function render() {
    const q = $('#q').value.trim().toLowerCase().replace(/^cn-?/, '');
    const st = $('#filter').value;
    const list = $('#list');
    if (view === 'codes') {
      const rows = data.codes.filter((c) => (!st || c.state === st) && match(q, c.code, c.code.replace(/-/g, ''), c.buyer, c.contact, c.note, c.user?.name, c.user?.email));
      list.innerHTML = rows.length ? rows.map((c) => `<div class="row">
        <div><div class="top-line"><code>${esc(c.code)}</code>${badge(c.state)}</div>
          <div class="meta">
            <span><i>Покупатель:</i> ${esc(c.buyer || '—')}${c.contact ? ' · ' + esc(c.contact) : ''}</span>
            <span><i>Срок:</i> ${c.days ? c.days + ' дн.' : 'бессрочно'}</span>
            <span><i>Создан:</i> ${date(c.createdAt)}</span>
            ${c.activateBy && c.status === 'new' ? `<span><i>Активировать до:</i> ${date(c.activateBy)}</span>` : ''}
            ${c.user ? `<span><i>Аккаунт:</i> ${esc(c.user.name)} · ${esc(c.user.email)}</span><span><i>Активирован:</i> ${dt(c.usedAt)}</span>` : ''}
            ${c.forUser ? `<span><i>Для аккаунта:</i> ${esc(c.forUser.email)}</span>` : ''}
            ${c.note ? `<span><i>Заметка:</i> ${esc(c.note)}</span>` : ''}
          </div></div>
        <div class="acts">
          <button class="btn btn-ghost btn-sm" data-copy="${esc(c.code)}">Копировать</button>
          ${c.status === 'new' ? `<button class="btn btn-ghost btn-sm" data-revoke-code="${esc(c.code)}">Отозвать</button>` : ''}
          ${c.status !== 'used' ? `<button class="btn btn-ghost btn-sm" data-delete-code="${esc(c.code)}">Удалить</button>` : ''}
          ${c.user ? `<button class="btn btn-ghost btn-sm" data-user="${esc(c.user.id)}">Пользователь</button>` : ''}
        </div></div>`).join('') : '<div class="empty">Ничего не найдено</div>';
    } else {
      const rows = data.users.filter((u) => (!st || u.state === st) && match(q, u.name, u.email, u.buyer, u.contact, u.note, ...u.codes, ...u.codes.map((c) => c.replace(/-/g, ''))));
      list.innerHTML = rows.length ? rows.map((u) => `<div class="row">
        <div><div class="top-line"><b>${esc(u.name)}</b>${badge(u.state, UL)}</div>
          <div class="meta">
            <span><i>Email:</i> ${esc(u.email)}</span>
            <span><i>Доступ до:</i> ${u.accessUntil ? date(u.accessUntil) : 'бессрочно'}</span>
            <span><i>Регистрация:</i> ${date(u.createdAt)}</span>
            <span><i>Последний вход:</i> ${dt(u.lastLoginAt)}</span>
            <span><i>Коды:</i> ${u.codes.map(esc).join(', ')}</span>
            ${u.contact ? `<span><i>Контакт:</i> ${esc(u.contact)}</span>` : ''}
            ${u.note ? `<span><i>Заметка:</i> ${esc(u.note)}</span>` : ''}
          </div></div>
        <div class="acts"><button class="btn btn-gold btn-sm" data-user="${esc(u.id)}">Управлять</button></div></div>`).join('') : '<div class="empty">Ничего не найдено</div>';
    }
  }
  document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
    view = b.dataset.view;
    document.querySelectorAll('[data-view]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    render();
  }));
  $('#q').addEventListener('input', render);
  $('#filter').addEventListener('change', render);

  /* ───── Создание кодов ───── */
  $('#daysSel').addEventListener('change', (e) => { $('#customDays').hidden = e.target.value !== 'custom'; });
  $('#createForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const msg = e.target.querySelector('.msg'); msg.textContent = '';
    if (f.days === 'custom') f.days = f.customDays;
    const { res, d } = await api('/api/admin/codes', f);
    if (!res.ok) { msg.textContent = d.message || 'Ошибка'; return; }
    clearForUser(); e.target.buyer.value = ''; e.target.contact.value = ''; e.target.note.value = ''; e.target.ref.value = ''; e.target.price.value = ''; loadRefs();
    dialog(`<h2>Код${d.codes.length > 1 ? 'ы' : ''} создан${d.codes.length > 1 ? 'ы' : ''}</h2>
      <p class="muted">Передайте код покупателю. Активация: страница входа → «Активировать код». Код можно использовать только один раз.</p>
      <div class="codes">${d.codes.map((c) => `<div><code>${esc(c.code)}</code><button class="btn btn-ghost btn-sm" data-copy="${esc(c.code)}">Копировать</button></div>`).join('')}</div>
      <p class="muted">Срок доступа: ${d.codes[0].days ? d.codes[0].days + ' дн. с момента активации' : 'бессрочно'}${d.codes[0].activateBy ? ` · активировать до ${date(d.codes[0].activateBy)}` : ''}.</p>`);
    load();
  });
  const clearForUser = () => { $('#createForm').forUserId.value = ''; $('#forUser').hidden = true; };
  function prefillForUser(u) {
    const f = $('#createForm');
    f.forUserId.value = u.id; f.buyer.value = u.name; f.contact.value = u.contact || u.email;
    $('#forUser').hidden = false;
    $('#forUser').innerHTML = `<span>Код продления для аккаунта <b>${esc(u.email)}</b> — активировать его сможет только этот пользователь.</span><button type="button" class="btn btn-ghost btn-sm" id="cancelFor">Отменить</button>`;
    $('#cancelFor').addEventListener('click', clearForUser);
    f.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ───── Действия ───── */
  const act = async (body, okText) => {
    const { res, d } = await api('/api/admin/action', body);
    if (!res.ok) { alert(d.message || 'Ошибка'); return null; }
    await load(); if (okText) toastIn(okText);
    return d;
  };
  const toastIn = (t) => { const p = $('#dlgBody .result'); if (p) p.textContent = t; };

  document.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.copy) { try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Скопировано'; setTimeout(() => (b.textContent = 'Копировать'), 1500); } catch { prompt('Скопируйте код:', b.dataset.copy); } }
    if (b.dataset.revokeCode && confirm(`Отозвать код ${b.dataset.revokeCode}? Его нельзя будет активировать.`)) act({ action: 'revoke-code', code: b.dataset.revokeCode });
    if (b.dataset.deleteCode && confirm(`Удалить код ${b.dataset.deleteCode} из списка?`)) act({ action: 'delete-code', code: b.dataset.deleteCode });
    if (b.dataset.user) userDialog(b.dataset.user);
    if (b.id === 'dlgClose') $('#dlg').close();
  });

  function dialog(html) {
    $('#dlgBody').innerHTML = html + '<div class="dlg-close"><button class="btn btn-ghost btn-sm" id="dlgClose" type="button">Закрыть</button></div>';
    if (!$('#dlg').open) $('#dlg').showModal();
  }

  function userDialog(id) {
    const u = data.users.find((x) => x.id === id); if (!u) return;
    dialog(`<p class="eyebrow">Пользователь</p><h2>${esc(u.name)}</h2>
      <p>${badge(u.state, UL)} <span class="muted">${esc(u.email)}</span></p>
      <div class="kv"><div><small>Доступ до</small><b>${u.accessUntil ? date(u.accessUntil) : 'Бессрочно'}</b></div><div><small>Последний вход</small><b>${dt(u.lastLoginAt)}</b></div>
      <div><small>Регистрация</small><b>${date(u.createdAt)}</b></div><div><small>Коды</small><b>${u.codes.map(esc).join(', ')}</b></div></div>
      <p class="result msg ok" aria-live="polite"></p>
      <div class="sec"><h3>Продлить доступ</h3><div class="grid">
        <button class="btn btn-ghost btn-sm" data-a="extend" data-days="30">+30 дней</button><button class="btn btn-ghost btn-sm" data-a="extend" data-days="90">+90 дней</button>
        <button class="btn btn-ghost btn-sm" data-a="extend" data-days="180">+180 дней</button><button class="btn btn-ghost btn-sm" data-a="extend" data-days="365">+1 год</button></div>
        <div class="inline"><input type="date" id="untilDate" aria-label="Доступ до даты"><button class="btn btn-ghost btn-sm" data-a="set-until">Установить дату</button><button class="btn btn-ghost btn-sm" data-a="unlimited">Бессрочно</button></div></div>
      <div class="sec"><h3>Ограничение доступа</h3><div class="grid">
        ${u.status === 'blocked' ? '<button class="btn btn-ghost btn-sm" data-a="unblock">Разблокировать</button>' : '<button class="btn btn-ghost btn-sm" data-a="block">Заблокировать</button>'}
        ${u.status === 'revoked' ? '<button class="btn btn-ghost btn-sm" data-a="restore">Восстановить доступ</button>' : '<button class="btn btn-danger btn-sm" data-a="revoke">Отозвать доступ</button>'}
        <button class="btn btn-ghost btn-sm" data-a="logout-all">Выйти на всех устройствах</button>
        <button class="btn btn-ghost btn-sm" data-a="newcode">Новый код для покупателя</button></div></div>
      <div class="sec"><h3>Восстановление доступа</h3><p class="muted">Выдайте одноразовый код (24 часа) после проверки личности покупателя. С ним ученик задаст новый пароль на странице входа → «Забыли пароль».</p>
        <button class="btn btn-ghost btn-sm" data-a="recovery">Создать код восстановления</button><div id="recOut"></div></div>
      <div class="sec"><h3>Заметка</h3><div class="inline"><input id="noteIn" maxlength="300" value="${esc(u.note)}"><button class="btn btn-ghost btn-sm" data-a="note">Сохранить</button></div></div>`);
    $('#dlgBody').onclick = async (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a;
      if (a === 'extend') return act({ action: 'extend', userId: id, days: +b.dataset.days }, `Продлено на ${b.dataset.days} дн.`).then(() => userDialog(id));
      if (a === 'set-until') { const v = $('#untilDate').value; if (!v) return alert('Выберите дату'); return act({ action: 'set-until', userId: id, until: v + 'T23:59:59' }).then(() => userDialog(id)); }
      if (a === 'unlimited') { if (confirm('Сделать доступ бессрочным?')) return act({ action: 'set-until', userId: id, until: 0 }).then(() => userDialog(id)); return; }
      if (a === 'block' && !confirm('Заблокировать пользователя? Он сразу потеряет доступ (не позднее 15 минут на открытых страницах).')) return;
      if (a === 'revoke' && !confirm('Полностью отозвать доступ? Пользователь не сможет войти, пока вы не восстановите доступ.')) return;
      if (a === 'newcode') { $('#dlg').close(); return prefillForUser(u); }
      if (a === 'note') return act({ action: 'note', userId: id, note: $('#noteIn').value }, 'Заметка сохранена');
      if (a === 'recovery') {
        const d = await act({ action: 'recovery', userId: id });
        if (d) { userDialog(id); $('#recOut').innerHTML = `<div class="codes"><div><code>${esc(d.recoveryCode)}</code><button class="btn btn-ghost btn-sm" data-copy="${esc(d.recoveryCode)}">Копировать</button></div></div><p class="muted">Действует до ${dt(d.expires)}. Показывается один раз.</p>`; }
        return;
      }
      await act({ action: a, userId: id });
      userDialog(id);
    };
  }

  /* ───── Обновления сайта ───── */
  async function loadUpdates() {
    const { res, d } = await api('/api/admin/updates');
    if (!res.ok) return;
    const list = (d.releases || []).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    $('#updList').innerHTML = list.length ? list.map((r) => `<div class="row"><div><div class="top-line"><b>v${esc(r.version)} · ${esc(r.title || 'Без заголовка')}</b><span class="badge b-active">${esc(r.date)}</span></div>
      <div class="meta">${r.items.map((x) => `<span>• ${esc(x)}</span>`).join('')}</div></div>
      <div class="acts"><button class="btn btn-ghost btn-sm" data-del-upd="${esc(r.version)}">Удалить</button></div></div>`).join('')
      : '<div class="empty">Опубликованных из админ-панели обновлений пока нет. Встроенная история — в файле content/updates.js.</div>';
  }
  $('#updForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = e.target.querySelector('.msg'); msg.className = 'msg wide'; msg.textContent = '';
    const { res, d } = await api('/api/admin/updates', Object.fromEntries(new FormData(e.target)));
    if (!res.ok) { msg.textContent = d.message || 'Ошибка'; return; }
    e.target.reset(); msg.className = 'msg wide ok'; msg.textContent = 'Опубликовано. Ученики увидят уведомление при следующем открытии сайта.';
    loadUpdates();
  });
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-del-upd]'); if (!b) return;
    if (!confirm(`Удалить запись обновления v${b.dataset.delUpd}?`)) return;
    await api('/api/admin/updates/delete', { version: b.dataset.delUpd }); loadUpdates();
  });


  /* ───── Партнёрская программа ───── */
  const RST = { pending: 'Ожидает проверки', ready: 'К выплате', paid: 'Выплачено', rejected: 'Отклонено' };
  const SRC = { code: 'код привязан при выдаче', form: 'указан при регистрации', link: 'переход по ссылке', manual: 'вручную' };
  const byn = (n) => (Math.round(n * 100) / 100).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' BYN';
  async function loadRefs() {
    const { res, d } = await api('/api/admin/referrals');
    if (!res.ok) return;
    const f = $('#refSet');
    if (!f.dataset.filled) { f.buyUrl.value = d.settings.buyUrl || ''; f.price.value = d.settings.price || ''; f.percent.value = d.settings.percent; f.holdDays.value = d.settings.holdDays; f.dataset.filled = '1'; }
    $('#refSales').innerHTML = d.sales.length ? d.sales.map((x) => `<div class="row"><div><div class="top-line"><b>${esc(x.buyer?.name || '—')} <span class="muted">${esc(x.buyer?.email || '')}</span></b><span class="badge b-${x.state}">${RST[x.state]}</span></div>
      <div class="meta"><span><i>Партнёр:</i> ${esc(x.partner?.name || '—')} (${esc(x.ref)})${x.partner?.email ? ' · ' + esc(x.partner.email) : ''}</span><span><i>Цена:</i> ${byn(x.price)}</span><span><i>Выплатить:</i> <b>${byn(x.reward)}</b> (${x.percent}%)</span><span><i>Дата:</i> ${date(x.createdAt)}</span><span><i>Как засчитано:</i> ${SRC[x.source] || x.source}</span>${x.state === 'pending' ? `<span><i>Проверка до:</i> ${date(x.holdUntil)}</span>` : ''}</div></div>
      <div class="acts">${x.state !== 'paid' && x.state !== 'rejected' ? `<button class="btn btn-gold btn-sm" data-ref-act="paid" data-buyer="${esc(x.buyerId)}">Выплачено</button><button class="btn btn-ghost btn-sm" data-ref-act="reject" data-buyer="${esc(x.buyerId)}">Отклонить</button>` : `<button class="btn btn-ghost btn-sm" data-ref-act="restore" data-buyer="${esc(x.buyerId)}">Вернуть в ожидание</button>`}<button class="btn btn-ghost btn-sm" data-ref-act="delete" data-buyer="${esc(x.buyerId)}">Удалить</button></div></div>`).join('')
      : '<div class="empty">Покупок по приглашениям пока нет.</div>';
    $('#refPartners').innerHTML = d.partners.length ? d.partners.map((p) => `<div class="row"><div><div class="top-line"><b>${esc(p.name)} <span class="muted">${esc(p.email)}</span></b><code>${esc(p.ref)}</code></div>
      <div class="meta"><span><i>Переходов:</i> ${p.visits} (уникальных ${p.uniq})</span><span><i>Купили:</i> ${p.buyers}</span><span><i>Начислено:</i> ${byn(p.earned)}</span><span><i>Выплачено:</i> ${byn(p.paid)}</span></div></div></div>`).join('')
      : '<div class="empty">Ученики ещё не открывали свою партнёрскую ссылку.</div>';
  }
  $('#refSet').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = e.target.querySelector('.msg'); msg.className = 'msg wide'; msg.textContent = '';
    const { res, d } = await api('/api/admin/referrals/settings', Object.fromEntries(new FormData(e.target)));
    if (!res.ok) { msg.textContent = d.message || 'Ошибка'; return; }
    msg.className = 'msg wide ok'; msg.textContent = 'Сохранено.';
  });
  $('#refAssign').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = e.target.querySelector('.msg'); msg.className = 'msg wide'; msg.textContent = '';
    const { res, d } = await api('/api/admin/referrals/assign', Object.fromEntries(new FormData(e.target)));
    if (!res.ok) { msg.textContent = d.message || 'Ошибка'; return; }
    e.target.reset(); msg.className = 'msg wide ok'; msg.textContent = 'Засчитано партнёру.'; loadRefs();
  });
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-ref-act]'); if (!b) return;
    const a = b.dataset.refAct;
    if (a === 'delete' && !confirm('Удалить запись о покупке? Партнёр перестанет её видеть.')) return;
    if (a === 'reject' && !confirm('Отклонить вознаграждение (например, клиент вернул деньги)?')) return;
    const { res, d } = await api('/api/admin/referrals/action', { buyerId: b.dataset.buyer, action: a });
    if (!res.ok) alert(d.message || 'Ошибка'); loadRefs();
  });

  /* ───── Тарифы калькулятора ───── */
  const CUR = ['BYN', 'USD', 'CNY', 'RUB'];
  const LEG = { cn: 'Китай → Москва', by: 'Москва → Беларусь' };
  function fixedRow(f, route) {
    f = f || { amount: '', cur: 'BYN', leg: 'cn' };
    return `<div class="tar-fx" data-fx>
      <input class="tf-amt" inputmode="decimal" value="${esc(f.amount)}" placeholder="0" aria-label="Сумма сбора">
      <select class="tf-cur" aria-label="Валюта">${CUR.map((c) => `<option${c === f.cur ? ' selected' : ''}>${c}</option>`).join('')}</select>
      ${route === 'by' ? `<select class="tf-leg" aria-label="Участок">${Object.entries(LEG).map(([k, v]) => `<option value="${k}"${k === (f.leg || 'cn') ? ' selected' : ''}>${v}</option>`).join('')}</select>` : '<input type="hidden" class="tf-leg" value="cn">'}
      <button type="button" class="btn btn-ghost btn-sm" data-fx-del aria-label="Удалить сбор">✕</button></div>`;
  }
  function routeBlock(route, t) {
    const title = route === 'by' ? 'Китай → Москва → Беларусь' : 'Китай → Москва';
    return `<div class="tar-route" data-route="${route}">
      <h3 class="sub-h">${title}</h3>
      <label class="f"><span>Карго Китай → Москва, USD за 1 кг</span><input class="tar-cargo" inputmode="decimal" value="${esc(t.cargoUsdPerKg)}"></label>
      ${route === 'by' ? `<label class="f"><span>Доставка Москва → Беларусь, BYN за 1 кг</span><input class="tar-perkg" inputmode="decimal" value="${esc(t.perKgByn)}"></label>` : ''}
      <div class="f wide"><span>Фиксированные сборы на всю партию</span>
        <div class="tar-fx-list">${(t.fixed || []).map((f) => fixedRow(f, route)).join('')}</div>
        <button type="button" class="btn btn-ghost btn-sm" data-fx-add>+ Добавить сбор</button></div>
    </div>`;
  }
  async function loadTariffs() {
    const { res, d } = await api('/api/admin/tariffs');
    if (!res.ok || !d.tariffs) return;
    $('#tarBody').innerHTML = routeBlock('by', d.tariffs.by) + routeBlock('msk', d.tariffs.msk);
  }
  function gatherTariffs() {
    const out = {};
    document.querySelectorAll('#tarBody .tar-route').forEach((rt) => {
      const o = { cargoUsdPerKg: rt.querySelector('.tar-cargo').value, fixed: [] };
      const pk = rt.querySelector('.tar-perkg'); if (pk) o.perKgByn = pk.value;
      rt.querySelectorAll('[data-fx]').forEach((fx) => o.fixed.push({ amount: fx.querySelector('.tf-amt').value, cur: fx.querySelector('.tf-cur').value, leg: fx.querySelector('.tf-leg').value }));
      out[rt.dataset.route] = o;
    });
    return out;
  }
  $('#tarBody').addEventListener('click', (e) => {
    const add = e.target.closest('[data-fx-add]'); if (add) { add.previousElementSibling.insertAdjacentHTML('beforeend', fixedRow(null, add.closest('.tar-route').dataset.route)); return; }
    const del = e.target.closest('[data-fx-del]'); if (del) del.closest('[data-fx]').remove();
  });
  $('#tarForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = e.target.querySelector('.msg'); msg.className = 'msg wide'; msg.textContent = '';
    const { res, d } = await api('/api/admin/tariffs', gatherTariffs());
    if (!res.ok) { msg.textContent = d.message || 'Ошибка'; return; }
    $('#tarBody').innerHTML = routeBlock('by', d.tariffs.by) + routeBlock('msk', d.tariffs.msk);
    msg.className = 'msg wide ok'; msg.textContent = 'Тарифы сохранены. Новые расчёты учитывают их сразу.';
  });

  api('/api/admin/me').then(({ res, d }) => {
    if (res.ok) { showApp(); load(); loadUpdates(); loadRefs(); loadTariffs(); }
    else { showLogin(); if (res.status === 503) $('#loginForm .msg').textContent = d.message; }
  });
})();

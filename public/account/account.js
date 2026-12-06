(() => {
  const $ = (s) => document.querySelector(s);
  const fmt = (t) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
  const STATE = { active: 'Активен', expired: 'Срок истёк', blocked: 'Заблокирован', revoked: 'Отозван' };
  const api = async (url, body) => {
    const res = await fetch(url, body ? { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { credentials: 'same-origin' });
    let d = {}; try { d = await res.json(); } catch {}
    return { res, d };
  };
  const render = (u) => {
    $('#hello').textContent = `Здравствуйте, ${u.name}!`;
    $('#state').innerHTML = `<span class="badge b-${u.state}">${STATE[u.state] || u.state}</span>`;
    $('#until').textContent = u.accessUntil ? fmt(u.accessUntil) : 'Бессрочно';
    $('#email').textContent = u.email;
    $('#created').textContent = fmt(u.createdAt);
    $('#codes').textContent = u.codes.length ? `Активированные коды: ${u.codes.join(', ')}` : '';
    const active = u.state === 'active';
    $('#go').hidden = !active; $('#toCourse').hidden = !active;
    $('#expiredNote').hidden = u.state !== 'expired';
  };
  const load = async () => {
    const { res, d } = await api('/api/me');
    if (res.status === 401 || res.status === 403) { location.replace('/login/' + (d.error === 'blocked' || d.error === 'revoked' ? `?reason=${d.error}` : '?next=/account/')); return; }
    if (!d.ok) { $('#hello').textContent = d.message || 'Ошибка загрузки'; return; }
    render(d.user);
  };
  document.querySelectorAll('input.code').forEach((inp) => inp.addEventListener('input', () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12).replace(/(.{4})(?=.)/g, '$1-'); }));
  const bind = (id, url, onOk) => $(id).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, msg = f.querySelector('.msg'), btn = f.querySelector('[type=submit]');
    msg.className = 'msg'; msg.textContent = '';
    btn.disabled = true;
    try {
      const { res, d } = await api(url, Object.fromEntries(new FormData(f)));
      if (res.ok && d.ok) { f.reset(); msg.className = 'msg ok'; msg.textContent = onOk(d); }
      else msg.textContent = d.message || 'Не удалось выполнить запрос.';
    } catch { msg.textContent = 'Нет связи с сервером.'; } finally { btn.disabled = false; }
  });
  bind('#redeem', '/api/redeem', (d) => { render(d.user); return 'Код активирован. ' + (d.user.accessUntil ? `Доступ до ${fmt(d.user.accessUntil)}.` : 'Доступ бессрочный.'); });
  bind('#pw', '/api/password', () => 'Пароль изменён.');
  $('#logout').addEventListener('click', async () => { await api('/api/logout', {}); location.replace('/login/?reason=logout'); });

  /* ───── Партнёрская программа ───── */
  const RS = { pending: 'Ожидает проверки', ready: 'К выплате', paid: 'Выплачено', rejected: 'Отклонено' };
  const money = (n) => (Math.round(n * 100) / 100).toLocaleString('ru-RU', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + ' BYN';
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const renderRef = (r) => {
    $('#refLink').value = r.link; $('#refCode').textContent = r.ref; $('#refPct').textContent = r.percent + '%';
    $('#refOff').hidden = r.ready;
    $('#refVisits').textContent = r.visits.total; $('#refBuyers').textContent = r.buyers;
    $('#refPending').textContent = money(r.totals.pending); $('#refReady').textContent = money(r.totals.ready); $('#refPaid').textContent = money(r.totals.paid);
    $('#refSales').innerHTML = r.sales.length ? r.sales.map((x) => `<div class="ref-sale"><span>${esc(x.name)}<small>${fmt(x.date)}${x.state === 'pending' ? ' · проверка до ' + fmt(x.holdUntil) : x.state === 'paid' && x.paidAt ? ' · выплачено ' + fmt(x.paidAt) : ''}</small></span><span style="text-align:right"><b>${money(x.reward)}</b><br><span class="badge b-${x.state}">${RS[x.state]}</span></span></div>`).join('')
      : '<div class="ref-empty">Пока никто не купил курс по вашей ссылке. Переходы засчитываются, а вознаграждение — только после оплаты и активации кода.</div>';
  };
  const loadRef = async () => { const { res, d } = await api('/api/referral'); if (res.ok && d.ok) renderRef(d); };
  $('#refCopy').addEventListener('click', async () => {
    const v = $('#refLink').value;
    try { await navigator.clipboard.writeText(v); } catch { $('#refLink').select(); document.execCommand('copy'); }
    $('#refCopy').textContent = 'Скопировано ✓'; setTimeout(() => { $('#refCopy').textContent = 'Копировать ссылку'; }, 1800);
  });
  if (navigator.share) { $('#refShare').hidden = false; $('#refShare').addEventListener('click', () => navigator.share({ title: 'Курс CN Logistics & Sourcing', text: 'Курс по закупкам в Китае и доставке в Беларусь:', url: $('#refLink').value }).catch(() => {})); }
  $('#refCheck').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, msg = f.querySelector('.msg'); msg.className = 'msg'; msg.textContent = '';
    const { res, d } = await api('/api/referral/check', { link: f.link.value });
    if (!res.ok || !d.ok) { msg.textContent = d.message || 'Не удалось проверить.'; return; }
    renderRef(d); msg.className = 'msg ok';
    msg.textContent = d.buyers ? `По ссылке купили курс: ${d.buyers}. Переходов: ${d.visits.total}. Подробности — в списке выше.` : `Покупок по ссылке пока нет. Переходов: ${d.visits.total}.`;
  });
  load().then(loadRef);
})();

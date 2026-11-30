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
  load();
})();

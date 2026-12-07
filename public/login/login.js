(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const card = $('#card');
  const params = new URLSearchParams(location.search);
  const next = params.get('next') || '/';
  const forms = ['f-login', 'f-reg', 'f-rec'].map((id) => document.getElementById(id));
  const tabs = { 't-login': 'f-login', 't-reg': 'f-reg' };

  const show = (fid) => {
    forms.forEach((f) => (f.hidden = f.id !== fid));
    Object.entries(tabs).forEach(([t, f]) => document.getElementById(t).setAttribute('aria-selected', String(f === fid)));
    const first = document.getElementById(fid).querySelector('input'); if (first && matchMedia('(hover:hover)').matches) first.focus();
  };
  Object.keys(tabs).forEach((t) => document.getElementById(t).addEventListener('click', () => show(tabs[t])));
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-tab]'); if (a) show(tabs[a.dataset.tab]);
    const b = e.target.closest('[data-show]'); if (b) show(b.dataset.show);
    const eye = e.target.closest('.eye');
    if (eye) { const i = eye.parentElement.querySelector('input'); const s = i.type === 'password'; i.type = s ? 'text' : 'password'; eye.setAttribute('aria-pressed', String(s)); }
  });
  if (params.get('tab') === 'code' || params.get('code')) show('f-reg');
  if (params.get('code')) $('#f-reg [name=code]').value = params.get('code');
  if (params.get('ref')) $('#f-reg [name=ref]').value = params.get('ref').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  const reasons = { blocked: 'Доступ к аккаунту заблокирован администратором. Обратитесь к куратору курса.', revoked: 'Доступ к курсу отозван. Обратитесь к администратору.', logout: 'Вы вышли из аккаунта.', not_configured: 'Платформа ещё не настроена. Администратору нужно добавить переменные SESSION_SECRET и ADMIN_PASSWORD в настройках Netlify (Site configuration → Environment variables) и перезапустить деплой.' };
  if (reasons[params.get('reason')]) { const r = $('#reason'); r.textContent = reasons[params.get('reason')]; r.hidden = false; if (params.get('reason') === 'logout') r.className = 'note okb'; }

  // Код: автоформат XXXX-XXXX-XXXX
  document.querySelectorAll('input.code').forEach((inp) => inp.addEventListener('input', () => {
    const raw = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
    inp.value = raw.replace(/(.{4})(?=.)/g, '$1-');
  }));

  forms.forEach((form) => form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = form.querySelector('.msg'), btn = form.querySelector('[type=submit]');
    msg.textContent = '';
    const data = Object.fromEntries(new FormData(form));
    for (const [k, v] of Object.entries(data)) if (k !== 'ref' && !String(v).trim()) { msg.textContent = 'Заполните все поля.'; form.querySelector(`[name=${k}]`).focus(); return; }
    if (data.password && data.password.length < 8 && form.id !== 'f-login') { msg.textContent = 'Пароль должен быть не короче 8 символов.'; return; }
    btn.disabled = true;
    try {
      const res = await fetch(form.dataset.api, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, next }) });
      let out = {}; try { out = await res.json(); } catch {}
      if (res.ok && out.ok) {
        const st = out.user?.state;
        // Приветственная анимация и экскурсия — только после первой активации кода (регистрации), не при обычном входе
        if (form.id === 'f-reg' && st === 'active') { try { sessionStorage.setItem('cn-welcome', '1'); } catch {} }
        location.replace(st && st !== 'active' ? '/account/' : (out.next || next || '/'));
        return;
      }
      msg.textContent = out.message || (res.status === 404 ? 'Сервер недоступен. Сайт должен работать на Netlify.' : 'Не удалось выполнить запрос. Попробуйте ещё раз.');
      card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
    } catch { msg.textContent = 'Нет связи с сервером. Проверьте интернет.'; }
    finally { btn.disabled = false; }
  }));
})();

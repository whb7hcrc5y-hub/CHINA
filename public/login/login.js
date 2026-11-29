(() => {
  const form = document.getElementById('form');
  const pw = document.getElementById('pw');
  const msg = document.getElementById('msg');
  const btn = document.getElementById('submit');
  const card = document.getElementById('card');
  const eye = document.getElementById('eye');
  const params = new URLSearchParams(location.search);
  const next = params.get('next') || '/';

  eye.addEventListener('click', () => {
    const show = pw.type === 'password';
    pw.type = show ? 'text' : 'password';
    eye.setAttribute('aria-pressed', String(show));
    eye.setAttribute('aria-label', show ? 'Скрыть пароль' : 'Показать пароль');
    pw.focus();
  });

  const fail = (text) => {
    msg.textContent = text;
    card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
    pw.select();
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.textContent = '';
    if (!pw.value) return fail('Введите пароль.');
    btn.disabled = true; btn.classList.add('loading');
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ password: pw.value, next }),
      });
      let data = {};
      try { data = await res.json(); } catch {}
      if (res.ok && data.ok) {
        card.classList.add('ok');
        setTimeout(() => location.replace(data.next || '/'), 380);
        return;
      }
      fail(data.message || (res.status === 404
        ? 'Сервер авторизации недоступен. Сайт должен быть запущен на Netlify.'
        : 'Не удалось войти. Попробуйте ещё раз.'));
    } catch {
      fail('Нет связи с сервером. Проверьте интернет и повторите попытку.');
    } finally {
      btn.disabled = false; btn.classList.remove('loading');
    }
  });
})();

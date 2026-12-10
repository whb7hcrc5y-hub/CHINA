// Единый серверный API платформы: /api/*  (Cloudflare Pages Functions → functions/api/[[path]].js)
// Все проверки кодов, паролей, сроков и прав выполняются здесь, на сервере.
import * as A from './access.mjs';
import { C, ACCESS_TTL, SESSION_TTL, ADMIN_TTL, signAccess, signAdmin, verifyAdmin, readCookie, cookie, safeNext, getEnv, secret } from './tokens.mjs';
import { sha256hex } from './crypto.mjs';
import { getRates, RatesError } from './rates.mjs';
import { calculate, CalcError, getTariffs, saveTariffs } from './calc.mjs';
import { getDb } from './store.mjs';
import * as R from './referral.mjs';

const json = (status, body, cookies = []) => {
  const h = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
  cookies.forEach((c) => h.append('Set-Cookie', c));
  return new Response(JSON.stringify(body), { status, headers: h });
};
const redirect = (to, cookies = []) => {
  const h = new Headers({ Location: to, 'Cache-Control': 'no-store' });
  cookies.forEach((c) => h.append('Set-Cookie', c));
  return new Response(null, { status: 302, headers: h });
};

export default async function handler(req, context) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');
  const secure = url.protocol === 'https:';
  const ck = (n, v, age, o = {}) => cookie(n, v, age, { secure, ...o });
  const clearAll = [ck(C.access, '', 0), ck(C.session, '', 0, { path: '/api' })];
  const ip = context?.ip || req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || 'local';
  const ua = req.headers.get('user-agent') || '';

  if (!secret() && req.method === 'GET' && path === 'refresh') return redirect('/login/?reason=not_configured');
  if (!secret()) return json(503, { ok: false, error: 'not_configured', message: 'Платформа ещё не настроена: администратор должен задать SESSION_SECRET в настройках Cloudflare.' });

  try {
    // ── Защита от CSRF: изменяющие запросы — только JSON и только с нашего сайта
    let body = {};
    if (req.method === 'POST') {
      const origin = req.headers.get('origin');
      if (origin && new URL(origin).host !== url.host) return json(403, { ok: false, error: 'origin' });
      if (!(req.headers.get('content-type') || '').includes('application/json')) return json(415, { ok: false, error: 'json_required' });
      const text = await req.text();
      if (text.length > 20000) return json(413, { ok: false });
      try { body = JSON.parse(text || '{}'); } catch { return json(400, { ok: false, error: 'bad_json' }); }
    }
    const P = (m, p) => req.method === m && path === p;
    const sessionTok = readCookie(req.headers.get('cookie'), C.session);
    const issue = async (u, session) => {
      const out = [];
      if (session) out.push(ck(C.session, session, SESSION_TTL, { path: '/api' }));
      if (A.userState(u) === 'active') out.push(ck(C.access, await signAccess(u), ACCESS_TTL));
      else out.push(ck(C.access, '', 0));
      return out;
    };

    /* ───── Ученик ───── */
    // Реферальная ссылка: учитываем переход и ведём в Telegram для покупки
    if (req.method === 'GET' && path.startsWith('r/')) {
      const { owner, to } = await R.visit(path.slice(2), { ip, ua });
      const cookies = owner ? [ck('cn_ref', owner.ref, 60 * 86400, { path: '/api' })] : [];
      return redirect(to || '/login/', cookies);
    }
    if (P('POST', 'register')) {
      await A.rateLimit('register', ip, 10, 3600);
      const { user, session } = await A.register(body, ua);
      // покупка засчитывается партнёру только здесь — после активации оплаченного кода
      try { await R.attribute(user, { formRef: body.ref, cookieRef: readCookie(req.headers.get('cookie'), 'cn_ref') }); } catch (e) { console.error('referral', e); }
      return json(200, { ok: true, user: A.publicUser(user), next: safeNext(body.next) }, await issue(user, session));
    }
    if (P('POST', 'login')) {
      const em = String(body.email || '').toLowerCase();
      await A.rateCheck('login-ip', ip, 30, 900);
      await A.rateCheck('login-email', em, 8, 900);
      let r;
      try { r = await A.login(body, ua); }
      catch (e) { if (e.code === 'invalid') { await A.rateHit('login-ip', ip, 900); await A.rateHit('login-email', em, 900); } throw e; }
      const { user, session } = r;
      return json(200, { ok: true, user: A.publicUser(user), next: safeNext(body.next) }, await issue(user, session));
    }
    if (P('POST', 'recover')) {
      await A.rateCheck('recover', ip, 10, 3600);
      let r;
      try { r = await A.recover(body, ua); } catch (e) { await A.rateHit('recover', ip, 3600); throw e; }
      const { user, session } = r;
      return json(200, { ok: true, user: A.publicUser(user) }, await issue(user, session));
    }
    if (P('POST', 'logout')) {
      await A.destroySession(sessionTok);
      return json(200, { ok: true }, clearAll);
    }
    if (P('GET', 'refresh')) {
      const next = safeNext(url.searchParams.get('next'));
      const u = await A.sessionUser(sessionTok);
      if (!u) return redirect(`/login/?next=${encodeURIComponent(next)}`, clearAll);
      const st = A.userState(u);
      if (st === 'active') return redirect(next, await issue(u));
      if (st === 'expired') return redirect('/account/?expired=1', [ck(C.access, '', 0)]);
      return redirect(`/login/?reason=${st}`, clearAll);
    }

    // Дальше — только для вошедших
    if (['me', 'redeem', 'password', 'video', 'rates', 'calc', 'updates', 'referral', 'referral/check', 'flag'].includes(path)) {
      const u = await A.sessionUser(sessionTok);
      if (!u) return json(401, { ok: false, error: 'auth', message: 'Войдите в аккаунт.' }, clearAll);
      const st = A.userState(u);
      if (st === 'blocked' || st === 'revoked') { await A.destroySession(sessionTok); return json(403, { ok: false, error: st, message: st === 'blocked' ? 'Доступ заблокирован администратором.' : 'Доступ к курсу отозван.' }, clearAll); }
      if (P('GET', 'me')) return json(200, { ok: true, user: A.publicUser(u), chat: getEnv('COURSE_CHAT_URL') || '' }, await issue(u));
      if (P('POST', 'redeem')) {
        await A.rateCheck('redeem', u.id, 10, 3600);
        let fresh;
        try { fresh = await A.redeem(u, body.code); } catch (e) { await A.rateHit('redeem', u.id, 3600); throw e; }
        return json(200, { ok: true, user: A.publicUser(fresh) }, await issue(fresh));
      }
      if (P('POST', 'password')) {
        await A.rateLimit('password', u.id, 10, 3600);
        const fresh = await A.changePassword(u, body.current, body.next);
        const session = await A.createSession(fresh, ua); // остальные устройства выходят
        return json(200, { ok: true }, await issue(fresh, session));
      }
      if (P('POST', 'flag')) {
        await A.rateLimit('flag', u.id, 60, 3600);
        const flags = await A.setFlag(u, body.key, body.value);
        return json(200, { ok: true, flags });
      }
      if (P('GET', 'referral')) return json(200, { ok: true, ...(await R.partnerData(u, url.origin)) });
      if (P('POST', 'referral/check')) {
        await A.rateLimit('refcheck', u.id, 60, 3600);
        const ref = R.refFromLink(body.link);
        if (!ref) return json(400, { ok: false, error: 'bad_link', message: 'Вставьте реферальную ссылку целиком, например …/api/r/ABC123.' });
        const data = await R.partnerData(u, url.origin);
        if (ref !== data.ref) return json(403, { ok: false, error: 'not_yours', message: 'Это не ваша ссылка. Проверить можно только свою реферальную ссылку.' });
        return json(200, { ok: true, ...data });
      }
      if (P('GET', 'updates')) return json(200, { ok: true, releases: await listReleases() });
      if (P('GET', 'rates') || P('POST', 'calc')) {
        if (st !== 'active') return json(402, { ok: false, error: 'expired', message: 'Срок доступа истёк.' });
        let rates;
        try { rates = await getRates(); } catch (e) { if (e instanceof RatesError) return json(503, { ok: false, error: 'rates_unavailable', message: e.message }); throw e; }
        // Курсы — официальные НБ РБ (публичные данные). Нужны для быстрого калькулятора «Стоимость товара».
        if (P('GET', 'rates')) return json(200, { ok: true, date: rates.date, source: rates.source, stale: !!rates.stale, byn: { BYN: 1, USD: rates.byn.USD, CNY: rates.byn.CNY, RUB: rates.byn.RUB } });
        await A.rateLimit('calc', u.id, 300, 3600);
        try { return json(200, { ok: true, result: calculate(body, rates, await getTariffs()) }); } catch (e) { if (e instanceof CalcError) return json(400, { ok: false, error: 'bad_input', message: e.message }); throw e; }
      }
      if (P('GET', 'video')) {
        if (st !== 'active') return json(402, { ok: false, error: 'expired', message: 'Срок доступа истёк.' });
        return json(200, await signedVideo(url.searchParams.get('id')));
      }
    }

    /* ───── Администратор ───── */
    if (path.startsWith('admin')) {
      const adminPw = getEnv('ADMIN_PASSWORD');
      if (!adminPw || adminPw.length < 12) return json(503, { ok: false, error: 'admin_not_configured', message: 'Задайте ADMIN_PASSWORD (не короче 12 символов) в переменных окружения Cloudflare.' });
      if (P('POST', 'admin/login')) {
        await A.rateCheck('admin-login', ip, 5, 900);
        await A.rateCheck('admin-login-all', 'all', 30, 3600);
        if (!(await A.checkAdminPassword(body.password, adminPw))) { await A.rateHit('admin-login', ip, 900); await A.rateHit('admin-login-all', 'all', 3600); await new Promise((r) => setTimeout(r, 600)); return json(401, { ok: false, error: 'invalid', message: 'Неверный пароль администратора.' }); }
        return json(200, { ok: true }, [ck(C.admin, await signAdmin(), ADMIN_TTL, { path: '/api/admin', sameSite: 'Strict' })]);
      }
      const isAdmin = await verifyAdmin(readCookie(req.headers.get('cookie'), C.admin));
      if (!isAdmin) return json(401, { ok: false, error: 'admin_auth', message: 'Требуется вход администратора.' });
      if (P('POST', 'admin/logout')) return json(200, { ok: true }, [ck(C.admin, '', 0, { path: '/api/admin', sameSite: 'Strict' })]);
      if (P('GET', 'admin/me')) return json(200, { ok: true });
      if (P('GET', 'admin/data')) return json(200, { ok: true, ...(await A.adminData()) });
      if (P('POST', 'admin/codes')) {
        await R.checkRef(body.ref);
        const codes = await A.createCodes(body);
        await R.bindCodes(codes, body.ref, body.price);
        return json(200, { ok: true, codes });
      }
      if (P('GET', 'admin/referrals')) return json(200, { ok: true, ...(await R.adminReferrals()) });
      if (P('POST', 'admin/referrals/settings')) return json(200, { ok: true, settings: await R.saveSettings(body) });
      if (P('POST', 'admin/referrals/action')) return json(200, await R.adminSaleAction(body));
      if (P('POST', 'admin/referrals/assign')) return json(200, await R.adminAssign(body));
      if (P('POST', 'admin/action')) return json(200, await A.adminAction(body));
      if (P('GET', 'admin/tariffs')) return json(200, { ok: true, tariffs: await getTariffs() });
      if (P('POST', 'admin/tariffs')) return json(200, { ok: true, tariffs: await saveTariffs(body) });
      if (P('GET', 'admin/updates')) return json(200, { ok: true, releases: await listReleases() });
      if (P('POST', 'admin/updates')) return json(200, await saveRelease(body));
      if (P('POST', 'admin/updates/delete')) { const db = await getDb(); await db.del(`updates/${cleanVer(body.version)}`); return json(200, { ok: true }); }
    }
    return json(404, { ok: false, error: 'not_found' });
  } catch (e) {
    if (e instanceof A.ApiError) return json(e.status, { ok: false, error: e.code, message: e.message });
    console.error(e);
    return json(500, { ok: false, error: 'server', message: 'Ошибка сервера. Попробуйте позже.' });
  }
}

/* ───── Обновления сайта (добавляются в админ-панели; встроенные — в public/content/updates.js) ───── */
const cleanVer = (v) => String(v || '').trim().replace(/[^0-9A-Za-z.\-]/g, '').slice(0, 20);
async function listReleases() {
  const db = await getDb();
  const keys = await db.list('updates/');
  return (await Promise.all(keys.map((k) => db.get(k)))).filter(Boolean);
}
async function saveRelease(b) {
  const version = cleanVer(b.version);
  if (!version) throw new A.ApiError(400, 'bad_version', 'Укажите номер версии, например 2.6.');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || '')) ? b.date : new Date().toISOString().slice(0, 10);
  const items = (Array.isArray(b.items) ? b.items : String(b.items || '').split('\n')).map((x) => String(x).replace(/[<>]/g, '').trim().slice(0, 300)).filter(Boolean).slice(0, 30);
  if (!items.length) throw new A.ApiError(400, 'bad_items', 'Добавьте хотя бы один пункт изменений.');
  const title = String(b.title || '').replace(/[<>]/g, '').trim().slice(0, 120);
  const db = await getDb();
  await db.set(`updates/${version}`, { version, date, title, items, createdAt: Date.now() });
  return { ok: true };
}

/** Защищённое видео Bunny Stream: временная подписанная ссылка (token authentication). */
async function signedVideo(id) {
  const lib = getEnv('BUNNY_LIBRARY_ID'), key = getEnv('BUNNY_TOKEN_KEY');
  if (!id || !/^[a-f0-9-]{36}$/i.test(id)) return { ok: false, error: 'bad_id' };
  if (!lib || !key) return { ok: false, error: 'video_not_configured', message: 'Видеохостинг не настроен (BUNNY_LIBRARY_ID / BUNNY_TOKEN_KEY).' };
  const expires = Math.floor(Date.now() / 1000) + 3 * 3600;
  const token = await sha256hex(key + id + expires);
  return { ok: true, url: `https://iframe.mediadelivery.net/embed/${encodeURIComponent(lib)}/${id}?token=${token}&expires=${expires}&autoplay=false&preload=true` };
}


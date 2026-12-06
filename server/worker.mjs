// Cloudflare Workers (режим «Worker + Static Assets»).
// Каждый запрос сначала проходит здесь (run_worker_first): API → server/api.mjs,
// всё остальное — через проверку доступа (server/gate.mjs), затем отдаются файлы из public/.
import api from './api.mjs';
import { gate } from './gate.mjs';
import { setEnv } from './tokens.mjs';

export default {
  async fetch(request, env) {
    setEnv(env);
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) return api(request, { ip: request.headers.get('cf-connecting-ip') || 'unknown' });
    return gate(request, () => env.ASSETS.fetch(request));
  },
};

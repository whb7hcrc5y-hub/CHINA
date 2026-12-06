// Cloudflare Pages: серверный API /api/* (вход, коды, аккаунты, админ-панель, видео).
import handler from '../../server/api.mjs';
import { setEnv } from '../../server/tokens.mjs';

export async function onRequest(context) {
  setEnv(context.env);
  return handler(context.request, { ip: context.request.headers.get('cf-connecting-ip') || 'unknown' });
}

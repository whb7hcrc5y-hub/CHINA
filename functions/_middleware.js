// Cloudflare Pages: выполняется для каждого запроса (кроме путей из public/_routes.json → exclude).
// Закрывает платные материалы до входа в аккаунт с активным доступом.
import { gate } from '../server/gate.mjs';
import { setEnv } from '../server/tokens.mjs';

export async function onRequest(context) {
  setEnv(context.env);
  return gate(context.request, () => context.next());
}

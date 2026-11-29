// Смена встроенного пароля учеников: node scripts/set-password.mjs "НовыйПароль"
// Записывает в netlify/lib/session.mjs только отпечаток пароля (сам пароль в код не попадает).
// После этого закоммитьте изменения — Netlify пересоберёт сайт, старые сессии перестанут действовать.
import { readFileSync, writeFileSync } from 'node:fs';
import { BUILTIN, deriveBuiltinKey } from '../netlify/lib/session.mjs';
const pw = process.argv[2];
if (!pw || pw.length < 8) { console.error('Укажите пароль не короче 8 символов: node scripts/set-password.mjs "Пароль"'); process.exit(1); }
const k = await deriveBuiltinKey(pw);
const hash = Buffer.from(await crypto.subtle.digest('SHA-256', k)).toString('hex');
const file = new URL('../netlify/lib/session.mjs', import.meta.url);
writeFileSync(file, readFileSync(file, 'utf8').replace(`hash: '${BUILTIN.hash}'`, `hash: '${hash}'`));
console.log('✓ Встроенный пароль обновлён. Закоммитьте netlify/lib/session.mjs и отправьте на GitHub.');

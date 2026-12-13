// Хранилище данных. На Cloudflare — база D1 (SQLite), привязка с именем DB.
// Таблица создаётся автоматически при первом обращении.
// Для локальной разработки и тестов — хранилище в памяти/файле (scripts/memory-store.mjs).
//
// Интерфейс: get(key) → объект|null, getMeta(key) → {data, etag}|null,
//            set(key, val, {onlyIfNew?, onlyIfMatch?}) → true|false (false = конфликт),
//            del(key), list(prefix) → [ключи]

class D1Store {
  constructor(d1) { this.d1 = d1; this.ready = null; }
  init() {
    return (this.ready ||= this.d1.prepare('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, e TEXT NOT NULL)').run());
  }
  tag() { const a = new Uint8Array(9); crypto.getRandomValues(a); return [...a].map((b) => b.toString(16).padStart(2, '0')).join(''); }
  async getMeta(k) {
    await this.init();
    const r = await this.d1.prepare('SELECT v, e FROM kv WHERE k = ?').bind(k).first();
    return r ? { data: JSON.parse(r.v), etag: r.e } : null;
  }
  async get(k) { return (await this.getMeta(k))?.data ?? null; }
  async set(k, v, o = {}) {
    await this.init();
    const val = JSON.stringify(v), e = this.tag();
    let r;
    if (o.onlyIfNew) r = await this.d1.prepare('INSERT INTO kv (k, v, e) VALUES (?, ?, ?) ON CONFLICT(k) DO NOTHING').bind(k, val, e).run();
    else if (o.onlyIfMatch) r = await this.d1.prepare('UPDATE kv SET v = ?, e = ? WHERE k = ? AND e = ?').bind(val, e, k, o.onlyIfMatch).run();
    else { await this.d1.prepare('INSERT INTO kv (k, v, e) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, e = excluded.e').bind(k, val, e).run(); return true; }
    return (r?.meta?.changes ?? 0) > 0; // атомарно: изменилась ровно одна строка или ни одной
  }
  async del(k) { await this.init(); await this.d1.prepare('DELETE FROM kv WHERE k = ?').bind(k).run(); }
  async list(prefix) {
    await this.init();
    const { results } = await this.d1.prepare('SELECT k FROM kv WHERE substr(k, 1, ?) = ? ORDER BY k').bind(prefix.length, prefix).all();
    return results.map((r) => r.k);
  }
}

let db = null, dbFor = null;
export async function getDb() {
  if (globalThis.__CN_DB__) return globalThis.__CN_DB__; // локально и в тестах
  const d1 = globalThis.__CN_ENV__?.DB;
  if (!d1) throw new Error('База данных D1 не подключена: добавьте привязку DB в настройках Cloudflare Workers.');
  if (dbFor !== d1) { db = new D1Store(d1); dbFor = d1; }
  return db;
}
export { D1Store };

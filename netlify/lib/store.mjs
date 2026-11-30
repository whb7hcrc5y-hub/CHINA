// Хранилище данных. На Netlify — Netlify Blobs (серверная база ключ-значение,
// недоступна из браузера). Для локальной разработки и тестов — память или файл.
//
// Интерфейс: get(key) → объект|null, getMeta(key) → {data, etag}|null,
//            set(key, val, {onlyIfNew?, onlyIfMatch?}) → true|false (false = конфликт),
//            del(key), list(prefix) → [ключи]
import { getEnv } from './tokens.mjs';

class MemoryStore {
  constructor(file) { this.file = file; this.m = new Map(); this.n = 0; this.loaded = false; }
  async load() {
    if (this.loaded || !this.file) { this.loaded = true; return; }
    this.loaded = true;
    try { const fs = await import('node:fs'); for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(this.file, 'utf8')))) this.m.set(k, v); } catch {}
  }
  async save() { if (!this.file) return; const fs = await import('node:fs'); const path = await import('node:path'); fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file, JSON.stringify(Object.fromEntries(this.m), null, 1)); }
  async getMeta(k) { await this.load(); const r = this.m.get(k); return r ? { data: structuredClone(r.v), etag: r.e } : null; }
  async get(k) { return (await this.getMeta(k))?.data ?? null; }
  async set(k, v, o = {}) {
    await this.load();
    const cur = this.m.get(k);
    if (o.onlyIfNew && cur) return false;
    if (o.onlyIfMatch && (!cur || cur.e !== o.onlyIfMatch)) return false;
    this.m.set(k, { v: structuredClone(v), e: String(++this.n) + Math.random().toString(36).slice(2, 6) });
    await this.save();
    return true;
  }
  async del(k) { await this.load(); this.m.delete(k); await this.save(); }
  async list(prefix) { await this.load(); return [...this.m.keys()].filter((k) => k.startsWith(prefix)); }
}

class BlobStore {
  constructor(s) { this.s = s; }
  async getMeta(k) { const r = await this.s.getWithMetadata(k, { type: 'json' }); return r ? { data: r.data, etag: r.etag } : null; }
  async get(k) { return (await this.s.get(k, { type: 'json' })) ?? null; }
  async set(k, v, o = {}) {
    const opts = o.onlyIfNew ? { onlyIfNew: true } : o.onlyIfMatch ? { onlyIfMatch: o.onlyIfMatch } : {};
    const r = await this.s.setJSON(k, v, opts);
    return r?.modified !== false;
  }
  async del(k) { await this.s.delete(k); }
  async list(prefix) { const { blobs } = await this.s.list({ prefix }); return blobs.map((b) => b.key); }
}

let db = null;
export async function getDb() {
  if (db) return db;
  if (globalThis.__CN_DB__) return (db = globalThis.__CN_DB__);
  if (getEnv('CN_LOCAL_DB')) return (db = new MemoryStore(getEnv('CN_LOCAL_DB') === 'memory' ? null : getEnv('CN_LOCAL_DB')));
  const { getStore } = await import('@netlify/blobs');
  return (db = new BlobStore(getStore({ name: 'cn-course', consistency: 'strong' })));
}
export { MemoryStore };

// Хранилище в памяти (с сохранением в файл) — для локальной разработки и автотестов.
// Повторяет поведение базы D1, включая атомарные условные записи.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export class MemoryStore {
  constructor(file) { this.file = file; this.m = new Map(); this.n = 0; try { if (file) for (const [k, v] of Object.entries(JSON.parse(readFileSync(file, 'utf8')))) this.m.set(k, v); } catch {} }
  save() { if (!this.file) return; mkdirSync(dirname(this.file), { recursive: true }); writeFileSync(this.file, JSON.stringify(Object.fromEntries(this.m), null, 1)); }
  async getMeta(k) { const r = this.m.get(k); return r ? { data: structuredClone(r.v), etag: r.e } : null; }
  async get(k) { return (await this.getMeta(k))?.data ?? null; }
  async set(k, v, o = {}) {
    const cur = this.m.get(k);
    if (o.onlyIfNew && cur) return false;
    if (o.onlyIfMatch && (!cur || cur.e !== o.onlyIfMatch)) return false;
    this.m.set(k, { v: structuredClone(v), e: String(++this.n) + Math.random().toString(36).slice(2, 6) });
    this.save();
    return true;
  }
  async del(k) { this.m.delete(k); this.save(); }
  async list(prefix) { return [...this.m.keys()].filter((k) => k.startsWith(prefix)).sort(); }
}

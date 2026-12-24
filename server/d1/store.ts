// AccountStore: keeps a person's records in the app's own database (D1).
// The default until they connect Notion.
import { type CollectionName, type Entity, type Snapshot, emptySnapshot } from '../../src/core/types';
import type { StorageAdapter } from '../storage';

interface Row {
  collection: CollectionName;
  id: string;
  data: string;
  created_at: string;
  updated_at: string;
}

const toEntity = (r: Row) => ({ ...JSON.parse(r.data), id: r.id, createdAt: r.created_at, updatedAt: r.updated_at }) as Entity;

const FIELD = /^[a-zA-Z0-9]{1,40}$/;
const META = new Set(['id', 'createdAt', 'updatedAt']);
const fields = (data: Record<string, unknown>) => Object.entries(data).filter(([k, v]) => FIELD.test(k) && !META.has(k) && v !== undefined);

export class NotFound extends Error {}

export class AccountStore implements StorageAdapter {
  constructor(
    private db: D1Database,
    private userId: string,
  ) {}

  async pull(since?: string): Promise<Snapshot> {
    const { results } = await this.db
      .prepare('SELECT collection, id, data, created_at, updated_at FROM records WHERE user_id = ? AND updated_at >= ? ORDER BY created_at, id')
      .bind(this.userId, since ?? '')
      .all<Row>();
    const snap = emptySnapshot();
    for (const r of results) (snap[r.collection] as Entity[]).push(toEntity(r));
    return snap;
  }

  async create(c: CollectionName, data: Record<string, unknown>, clientId?: string): Promise<Entity> {
    // Deriving the id from the client's makes a retried create a no-op.
    const id = clientId && /^tmp_[a-z0-9]{8,40}$/.test(clientId) ? `r_${clientId.slice(4)}` : `r_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await this.db
      .prepare('INSERT INTO records (user_id, collection, id, data, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5) ON CONFLICT DO NOTHING')
      .bind(this.userId, c, id, JSON.stringify(Object.fromEntries(fields(data))), now)
      .run();
    return this.get(c, id);
  }

  async update(c: CollectionName, id: string, patch: Record<string, unknown>): Promise<Entity> {
    // json_set per field, so two devices editing different fields both win.
    const set = fields(patch);
    const expr = set.length ? `json_set(data, ${set.map(() => '?, json(?)').join(', ')})` : 'data';
    await this.db
      .prepare(`UPDATE records SET data = ${expr}, updated_at = ? WHERE user_id = ? AND collection = ? AND id = ?`)
      .bind(...set.flatMap(([k, v]) => [`$.${k}`, JSON.stringify(v)]), new Date().toISOString(), this.userId, c, id)
      .run();
    return this.get(c, id);
  }

  async remove(c: CollectionName, id: string): Promise<void> {
    await this.db.prepare('DELETE FROM records WHERE user_id = ? AND collection = ? AND id = ?').bind(this.userId, c, id).run();
  }

  async clear(): Promise<void> {
    await this.db.prepare('DELETE FROM records WHERE user_id = ?').bind(this.userId).run();
  }

  private async get(c: CollectionName, id: string): Promise<Entity> {
    const row = await this.db
      .prepare('SELECT collection, id, data, created_at, updated_at FROM records WHERE user_id = ? AND collection = ? AND id = ?')
      .bind(this.userId, c, id)
      .first<Row>();
    if (!row) throw new NotFound('Record not found');
    return toEntity(row);
  }
}

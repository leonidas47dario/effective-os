// NotionStore: the Notion storage adapter. Implements StorageAdapter, so a
// Postgres or file adapter can replace it without touching the API or UI.
import { COLLECTIONS, type CollectionName, type Entity, type Snapshot, emptySnapshot } from '../../src/core/types';
import type { StorageAdapter } from '../storage';
import { Notion } from './client';
import { SCHEMA, fromPage, propertySpec, toProperties } from './schema';

export type SourceIds = Record<CollectionName, string>;

export class NotionStore implements StorageAdapter {
  constructor(
    private notion: Notion,
    private ds: SourceIds,
  ) {}

  /**
   * Find the app's databases under the home page, create any that are
   * missing, and add any missing properties. Safe to run repeatedly.
   */
  static async connect(notion: Notion, rootPageId: string): Promise<SourceIds> {
    const existing = await notion.childDatabases(rootPageId);
    const ds: Partial<SourceIds> = {};
    for (const c of COLLECTIONS) {
      const hit = existing.find((d) => d.title.trim().toLowerCase() === SCHEMA[c].title.toLowerCase());
      if (hit) {
        const db = await notion.request('GET', `/databases/${hit.id}`);
        ds[c] = db.data_sources[0].id;
      }
    }
    // Create in dependency order so relations can point at their targets.
    for (const c of COLLECTIONS) {
      if (ds[c]) continue;
      const db = await notion.request('POST', '/databases', {
        parent: { type: 'page_id', page_id: rootPageId },
        title: [{ type: 'text', text: { content: SCHEMA[c].title } }],
        initial_data_source: { properties: propertySpec(c, ds) },
      });
      ds[c] = db.data_sources[0].id;
    }
    // Repair: add properties that are missing (e.g. renamed in Notion).
    for (const c of COLLECTIONS) {
      const src = await notion.request('GET', `/data_sources/${ds[c]}`);
      const want = propertySpec(c, ds);
      const missing: Record<string, unknown> = {};
      for (const [name, spec] of Object.entries(want)) if (!src.properties[name] && !(spec as any).title) missing[name] = spec;
      if (Object.keys(missing).length) await notion.request('PATCH', `/data_sources/${ds[c]}`, { properties: missing });
    }
    return ds as SourceIds;
  }

  async pull(since?: string): Promise<Snapshot> {
    const snap = emptySnapshot();
    // Notion stores last_edited_time to the minute, so step back a minute.
    const filter = since
      ? { timestamp: 'last_edited_time', last_edited_time: { on_or_after: new Date(Date.parse(since) - 60_000).toISOString() } }
      : undefined;
    for (const c of COLLECTIONS) {
      const pages = await this.notion.queryAll(this.ds[c], filter);
      (snap[c] as Entity[]) = pages.filter((p) => !p.in_trash && !p.archived).map((p) => fromPage(c, p));
    }
    return snap;
  }

  async create(c: CollectionName, data: Record<string, unknown>): Promise<Entity> {
    const page = await this.notion.request('POST', '/pages', {
      parent: { type: 'data_source_id', data_source_id: this.ds[c] },
      properties: toProperties(c, data),
    });
    return fromPage(c, page);
  }

  async update(c: CollectionName, id: string, patch: Record<string, unknown>): Promise<Entity> {
    const page = await this.notion.request('PATCH', `/pages/${id}`, { properties: toProperties(c, patch) });
    return fromPage(c, page);
  }

  async remove(_c: CollectionName, id: string): Promise<void> {
    await this.notion.request('PATCH', `/pages/${id}`, { in_trash: true });
  }
}

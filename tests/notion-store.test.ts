import { afterEach, describe, expect, it, vi } from 'vitest';
import { Notion } from '../server/notion/client';
import { NotionStore } from '../server/notion/store';

/** A tiny in-memory stand-in for the Notion API (2025-09-03 shapes). */
function fakeNotion() {
  const calls: { method: string; path: string; body: any }[] = [];
  const dbs: Record<string, { title: string; ds: string; props: Record<string, any> }> = {};
  const pages: any[] = [];
  let n = 0;
  const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  vi.stubGlobal('fetch', async (url: string, init: any) => {
    const path = url.replace('https://api.notion.com/v1', '');
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method: init.method, path, body });
    if (path.startsWith('/blocks/')) return json({ results: Object.entries(dbs).map(([id, d]) => ({ type: 'child_database', id, child_database: { title: d.title } })), has_more: false });
    if (init.method === 'POST' && path === '/databases') {
      const id = `db${++n}`;
      dbs[id] = { title: body.title[0].text.content, ds: `ds${n}`, props: body.initial_data_source.properties };
      return json({ id, data_sources: [{ id: `ds${n}` }] });
    }
    if (init.method === 'GET' && path.startsWith('/databases/')) return json({ data_sources: [{ id: dbs[path.split('/')[2]].ds }] });
    if (init.method === 'GET' && path.startsWith('/data_sources/')) return json({ properties: Object.values(dbs).find((d) => d.ds === path.split('/')[2])!.props });
    if (init.method === 'PATCH' && path.startsWith('/data_sources/')) return json({});
    if (path.endsWith('/query')) {
      const ds = path.split('/')[2];
      return json({ results: pages.filter((p) => p.parent.data_source_id === ds), has_more: false });
    }
    if (init.method === 'POST' && path === '/pages') {
      // Real responses carry plain_text on every rich text run.
      for (const v of Object.values<any>(body.properties)) for (const k of ['title', 'rich_text']) v[k]?.forEach((r: any) => (r.plain_text = r.text.content));
      const p = { id: `page${++n}`, parent: body.parent, properties: body.properties, created_time: '2026-12-21T09:00:00.000Z', last_edited_time: '2026-12-21T09:00:00.000Z' };
      pages.push(p);
      return json(p);
    }
    return json({ message: 'not found' }, 404);
  });
  return { calls, dbs, pages };
}

afterEach(() => vi.unstubAllGlobals());

describe('NotionStore', () => {
  it('creates all eight databases with relations pointing at earlier ones', async () => {
    const f = fakeNotion();
    const ds = await NotionStore.connect(new Notion('t', 0), 'root');
    expect(Object.keys(ds).sort()).toEqual(['compass', 'goals', 'habits', 'items', 'projects', 'reviews', 'roles', 'routines']);
    const habits = Object.values(f.dbs).find((d) => d.title === 'Habits')!;
    expect(habits.props.Routine.relation.data_source_id).toBe(ds.routines);
    expect(habits.props['Done on']).toEqual({ rich_text: {} });
    const items = Object.values(f.dbs).find((d) => d.title === 'Items')!;
    expect(items.props.Project.relation).toEqual({ data_source_id: ds.projects, type: 'single_property', single_property: {} });
    expect(items.props.Role.relation.data_source_id).toBe(ds.roles);
  }, 20000);

  it('reuses existing databases on reconnect and round-trips an item', async () => {
    const f = fakeNotion();
    const notion = new Notion('t', 0);
    const ds = await NotionStore.connect(notion, 'root');
    const created = f.calls.filter((c) => c.path === '/databases' && c.method === 'POST').length;
    await NotionStore.connect(notion, 'root');
    expect(f.calls.filter((c) => c.path === '/databases' && c.method === 'POST').length).toBe(created);
    const store = new NotionStore(notion, ds);
    const item: any = await store.create('items', { title: 'Call the bank', status: 'next', context: '@phone' });
    expect(item.id).toMatch(/^page/);
    const snap = await store.pull();
    expect(snap.items).toHaveLength(1);
    expect(snap.items[0]).toMatchObject({ title: 'Call the bank', status: 'next', context: '@phone' });
  }, 30000);
});

// A small Notion API client: plain fetch (runs on Workers and Node),
// a request queue that stays under Notion's ~3 requests/second limit, and
// retries with backoff on 429 and 5xx.

export const NOTION_VERSION = '2025-09-03';
const BASE = 'https://api.notion.com/v1';

export class NotionError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const MIN_GAP_MS = 340;

export class Notion {
  // One queue per client, and one client per API request: Workers cannot await
  // work that another request started. The 429 retry covers overlapping requests.
  private chain: Promise<unknown> = Promise.resolve();
  private last = 0;

  constructor(
    private token: string,
    private gapMs = MIN_GAP_MS,
  ) {}

  private throttle<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(async () => {
      const wait = this.last + this.gapMs - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      this.last = Date.now();
      return fn();
    });
    this.chain = run.catch(() => undefined);
    return run;
  }

  async request<T = any>(method: string, path: string, body?: unknown, attempt = 0): Promise<T> {
    const res = await this.throttle(() =>
      fetch(BASE + path, {
        method,
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Notion-Version': NOTION_VERSION,
          'Content-Type': 'application/json',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    if (res.status === 429 || res.status >= 500) {
      if (attempt < 4) {
        const after = Number(res.headers.get('retry-after')) || 2 ** attempt;
        await new Promise((r) => setTimeout(r, after * 1000));
        return this.request(method, path, body, attempt + 1);
      }
    }
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) throw new NotionError(res.status, json.code ?? 'error', json.message ?? res.statusText);
    return json as T;
  }

  /** Every result of a paginated POST query. */
  async queryAll(dataSourceId: string, filter?: unknown): Promise<any[]> {
    const out: any[] = [];
    let cursor: string | undefined;
    do {
      const r = await this.request('POST', `/data_sources/${dataSourceId}/query`, {
        page_size: 100,
        start_cursor: cursor,
        ...(filter ? { filter } : {}),
      });
      out.push(...r.results);
      cursor = r.has_more ? r.next_cursor : undefined;
    } while (cursor);
    return out;
  }

  async childDatabases(pageId: string): Promise<{ id: string; title: string }[]> {
    const out: { id: string; title: string }[] = [];
    let cursor: string | undefined;
    do {
      const q = cursor ? `?page_size=100&start_cursor=${cursor}` : '?page_size=100';
      const r = await this.request('GET', `/blocks/${pageId}/children${q}`);
      for (const b of r.results) if (b.type === 'child_database') out.push({ id: b.id, title: b.child_database.title });
      cursor = r.has_more ? r.next_cursor : undefined;
    } while (cursor);
    return out;
  }

  /** Pages the integration can see: used to choose the app's home page. */
  async searchPages(query = ''): Promise<{ id: string; title: string; url: string }[]> {
    const r = await this.request('POST', '/search', {
      query,
      filter: { property: 'object', value: 'page' },
      page_size: 50,
    });
    return r.results
      .filter((p: any) => p.parent?.type !== 'data_source_id' && p.parent?.type !== 'database_id')
      .map((p: any) => ({
        id: p.id,
        url: p.url,
        title:
          (Object.values(p.properties ?? {}).find((x: any) => x.type === 'title') as any)?.title?.map((t: any) => t.plain_text).join('') ||
          'Untitled',
      }));
  }
}

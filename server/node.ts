// Run the API (and, in production, the built web app) on plain Node:
//   npm run dev     -> API on :8787, Vite on :5173 with /api proxied
//   npm start       -> one server on :8787 serving dist/ and /api
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { readFileSync, existsSync } from 'node:fs';

// Minimal .env loader, so there is no extra dependency.
for (const f of ['.env.local', '.env']) {
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const { app: api } = await import('./app');
const root = new Hono();
root.route('/', api);
if (process.env.NODE_ENV === 'production') {
  root.use('/*', serveStatic({ root: './dist' }));
  root.get('*', serveStatic({ path: './dist/index.html' }));
}

const port = Number(process.env.PORT ?? 8787);
serve({ fetch: root.fetch, port });
console.log(`Effective OS API on http://localhost:${port}`);

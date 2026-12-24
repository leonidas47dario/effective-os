// Cloudflare Workers entry point. Static files are served from dist/ and only
// /api/* reaches this code (see run_worker_first in wrangler.jsonc).
import { app } from './app';

export default app;

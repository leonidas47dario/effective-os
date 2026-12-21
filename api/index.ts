// Vercel entry point: every /api/* request is rewritten here (vercel.json)
// and handled by the Hono app.
import { handle } from 'hono/vercel';
import { app } from '../server/app';

const handler = handle(app);
export const GET = handler;
export const POST = handler;
export const PATCH = handler;
export const DELETE = handler;

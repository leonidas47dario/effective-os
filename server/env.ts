export interface Env {
  DB: D1Database;
  TIER: 'uat' | 'production';
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Encrypts Notion tokens at rest. */
  TOKEN_KEY?: string;
  NOTION_CLIENT_ID?: string;
  NOTION_CLIENT_SECRET?: string;
}

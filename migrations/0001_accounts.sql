-- One row per person, keyed by their Google account id.
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  google_sub TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  picture TEXT,
  -- Where this person's tasks live: 'account' (records below) or 'notion'.
  store TEXT NOT NULL DEFAULT 'account',
  notion_token TEXT,      -- encrypted with TOKEN_KEY
  notion_workspace TEXT,
  notion_root TEXT,
  notion_sources TEXT,    -- JSON: collection -> Notion data source id
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);

-- Only a hash of the cookie is stored, so a leaked table cannot sign anyone in.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);

-- Every item, project, role, habit and setting of accounts not using Notion.
CREATE TABLE records (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  collection TEXT NOT NULL,
  id TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, collection, id)
);
CREATE INDEX records_changed ON records (user_id, updated_at);

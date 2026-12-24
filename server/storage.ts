import type { CollectionName, Entity, Snapshot } from '../src/core/types';

/**
 * Any long-term store the app can run on. Two adapters
 * exist: the account store (D1) and Notion. The API, the web app and the phase 2 MCP server only ever see this interface.
 */
export interface StorageAdapter {
  /** Everything, or only what changed since an ISO time (deletions need a full pull). */
  pull(since?: string): Promise<Snapshot>;
  /** clientId is the caller's temporary id, for stores that can use it to make retries safe. */
  create(c: CollectionName, data: Record<string, unknown>, clientId?: string): Promise<Entity>;
  update(c: CollectionName, id: string, patch: Record<string, unknown>): Promise<Entity>;
  remove(c: CollectionName, id: string): Promise<void>;
}

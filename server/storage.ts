import type { CollectionName, Entity, Snapshot } from '../src/core/types';

/**
 * Any long-term store the app can run on. Notion is the first adapter; the
 * API, the web app and the phase 2 MCP server only ever see this interface.
 */
export interface StorageAdapter {
  /** Everything, or only what changed since an ISO time (deletions need a full pull). */
  pull(since?: string): Promise<Snapshot>;
  create(c: CollectionName, data: Record<string, unknown>): Promise<Entity>;
  update(c: CollectionName, id: string, patch: Record<string, unknown>): Promise<Entity>;
  remove(c: CollectionName, id: string): Promise<void>;
}

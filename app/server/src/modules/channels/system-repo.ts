import { eq } from 'drizzle-orm';
import { channelConnections } from '../../db/schema.ts';
import type { SystemDb } from '../../platform/db-system.ts';

/**
 * The one cross-user read of this module (ADR 0015 allowlist): which connections are live, so
 * the worker can keep a receive loop for each. Ids only: the credential is read later under the
 * owner's own scope.
 */
export interface LiveConnection {
  readonly id: string;
  readonly userId: string;
}

export interface ChannelsSystemRepo {
  liveConnections(): Promise<LiveConnection[]>;
}

export function createChannelsSystemRepo(db: SystemDb): ChannelsSystemRepo {
  return {
    liveConnections: () =>
      db
        .select({ id: channelConnections.id, userId: channelConnections.userId })
        .from(channelConnections)
        .where(eq(channelConnections.status, 'active')),
  };
}

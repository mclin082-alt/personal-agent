import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/**
 * System table (no user_id): records process heartbeats only and holds no user data.
 * User-data tables are added from S1 on and must always carry user_id.
 */
export const systemHeartbeats = pgTable('system_heartbeats', {
  name: text('name').primaryKey(),
  beatAt: timestamp('beat_at', { withTimezone: true }).notNull(),
});

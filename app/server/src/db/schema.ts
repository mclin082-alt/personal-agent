import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/**
 * 系统表（无 user_id）：只记录进程心跳，不含任何用户数据。
 * 用户数据表从 S1 开始添加，且必须带 user_id。
 */
export const systemHeartbeats = pgTable('system_heartbeats', {
  name: text('name').primaryKey(),
  beatAt: timestamp('beat_at', { withTimezone: true }).notNull(),
});

import { eq, sql } from 'drizzle-orm';
import { systemHeartbeats } from '../../db/schema.ts';
import type { Db } from '../../platform/db.ts';

// 系统模块只访问系统表（无 user_id），因此这里的函数不接收 UserScope。
// 用户数据模块的 repo 函数第一个参数必须是 UserScope。

export async function pingDb(db: Db): Promise<boolean> {
  try {
    await db.execute(sql`select 1`);
    return true;
  } catch {
    return false;
  }
}

export async function recordHeartbeat(db: Db, name: string, at: Date): Promise<void> {
  await db
    .insert(systemHeartbeats)
    .values({ name, beatAt: at })
    .onConflictDoUpdate({ target: systemHeartbeats.name, set: { beatAt: at } });
}

export async function lastHeartbeat(db: Db, name: string): Promise<Date | null> {
  const rows = await db
    .select({ beatAt: systemHeartbeats.beatAt })
    .from(systemHeartbeats)
    .where(eq(systemHeartbeats.name, name))
    .limit(1);
  return rows[0]?.beatAt ?? null;
}

import { eq } from 'drizzle-orm';
import type { Db } from './client';
import { users } from './schema';

/** Внутренний id пользователя по VK id; запись создаётся при первом обращении. */
export function ensureUserId(db: Db, vkUserId: number): number {
  db.insert(users).values({ vkId: vkUserId }).onConflictDoNothing().run();
  const user = db.select({ id: users.id }).from(users).where(eq(users.vkId, vkUserId)).get();
  if (!user) throw new Error(`Не удалось сохранить пользователя ${vkUserId}`);
  return user.id;
}

export function findUserId(db: Db, vkUserId: number): number | undefined {
  return db.select({ id: users.id }).from(users).where(eq(users.vkId, vkUserId)).get()?.id;
}

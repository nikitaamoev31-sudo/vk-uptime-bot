import { and, asc, count, eq, isNull, lt, or, sql } from 'drizzle-orm';
import { toDbTime } from '../utils/time';
import type { Db } from './client';
import { checks, monitors, users } from './schema';
import { ensureUserId, findUserId } from './usersRepository';

export type Monitor = typeof monitors.$inferSelect;

export interface MonitorWithOwner extends Monitor {
  vkUserId: number;
}

export interface MonitorStats extends Monitor {
  /** Процент успешных проверок за 24 часа, null — проверок ещё не было. */
  uptime24h: number | null;
  avgResponseMs: number | null;
  checks24h: number;
}

export type AddMonitorResult = { ok: true; monitor: Monitor } | { ok: false; reason: 'duplicate' | 'limit' };

export interface CheckRecord {
  up: boolean;
  statusCode?: number;
  responseMs: number;
  error?: string;
}

export interface MonitorStateUpdate {
  isUp: boolean | null;
  failStreak: number;
  sslDaysLeft: number | null;
  lastChangeAt: string | null;
}

export interface MonitorStore {
  add(vkUserId: number, url: string, limit: number): AddMonitorResult;
  list(vkUserId: number): MonitorStats[];
  removeByPosition(vkUserId: number, position: number): Monitor | null;
  due(intervalMin: number, now?: Date): MonitorWithOwner[];
  recordCheck(monitorId: number, check: CheckRecord, state: MonitorStateUpdate, now?: Date): void;
  pruneChecks(olderThanDays: number, now?: Date): number;
}

export class MonitorRepository implements MonitorStore {
  constructor(private readonly db: Db) {}

  add(vkUserId: number, url: string, limit: number): AddMonitorResult {
    const userId = ensureUserId(this.db, vkUserId);
    return this.db.transaction((tx) => {
      const existing = tx
        .select({ id: monitors.id })
        .from(monitors)
        .where(and(eq(monitors.userId, userId), eq(monitors.url, url)))
        .get();
      if (existing) return { ok: false as const, reason: 'duplicate' as const };

      const [{ total }] = tx
        .select({ total: count() })
        .from(monitors)
        .where(eq(monitors.userId, userId))
        .all();
      if (total >= limit) return { ok: false as const, reason: 'limit' as const };

      const monitor = tx.insert(monitors).values({ userId, url }).returning().get();
      return { ok: true as const, monitor };
    });
  }

  /** Сайты пользователя в порядке добавления, со статистикой за сутки. */
  list(vkUserId: number): MonitorStats[] {
    const userId = findUserId(this.db, vkUserId);
    if (userId === undefined) return [];
    const since = toDbTime(new Date(Date.now() - 86_400_000));
    return this.db
      .select({
        monitor: monitors,
        checks24h: sql<number>`count(${checks.id})`,
        upCount: sql<number>`coalesce(sum(case when ${checks.up} then 1 else 0 end), 0)`,
        avgResponseMs: sql<number | null>`avg(case when ${checks.up} then ${checks.responseMs} end)`,
      })
      .from(monitors)
      .leftJoin(checks, and(eq(checks.monitorId, monitors.id), sql`${checks.checkedAt} >= ${since}`))
      .where(eq(monitors.userId, userId))
      .groupBy(monitors.id)
      .orderBy(asc(monitors.id))
      .all()
      .map((row) => ({
        ...row.monitor,
        checks24h: row.checks24h,
        uptime24h: row.checks24h ? (row.upCount / row.checks24h) * 100 : null,
        avgResponseMs: row.avgResponseMs === null ? null : Math.round(row.avgResponseMs),
      }));
  }

  removeByPosition(vkUserId: number, position: number): Monitor | null {
    const userId = findUserId(this.db, vkUserId);
    if (userId === undefined) return null;
    const target = this.db
      .select()
      .from(monitors)
      .where(eq(monitors.userId, userId))
      .orderBy(asc(monitors.id))
      .limit(1)
      .offset(position - 1)
      .get();
    if (!target) return null;
    this.db.delete(monitors).where(eq(monitors.id, target.id)).run();
    return target;
  }

  /** Сайты, которые пора проверить. */
  due(intervalMin: number, now = new Date()): MonitorWithOwner[] {
    const threshold = toDbTime(new Date(now.getTime() - intervalMin * 60_000 + 5_000));
    return this.db
      .select({ monitor: monitors, vkUserId: users.vkId })
      .from(monitors)
      .innerJoin(users, eq(users.id, monitors.userId))
      .where(or(isNull(monitors.lastCheckedAt), lt(monitors.lastCheckedAt, threshold)))
      .orderBy(asc(monitors.lastCheckedAt))
      .all()
      .map((row) => ({ ...row.monitor, vkUserId: row.vkUserId }));
  }

  recordCheck(monitorId: number, check: CheckRecord, state: MonitorStateUpdate, now = new Date()): void {
    const at = toDbTime(now);
    this.db.transaction((tx) => {
      tx.insert(checks)
        .values({
          monitorId,
          up: check.up,
          statusCode: check.statusCode ?? null,
          responseMs: check.responseMs,
          error: check.error ?? null,
          checkedAt: at,
        })
        .run();
      tx.update(monitors)
        .set({ ...state, lastCheckedAt: at })
        .where(eq(monitors.id, monitorId))
        .run();
    });
  }

  pruneChecks(olderThanDays: number, now = new Date()): number {
    const before = toDbTime(new Date(now.getTime() - olderThanDays * 86_400_000));
    return this.db.delete(checks).where(lt(checks.checkedAt, before)).run().changes;
  }
}

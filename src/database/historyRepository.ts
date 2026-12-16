import { desc, eq } from 'drizzle-orm';
import type { Db } from './client';
import { requests } from './schema';
import { ensureUserId, findUserId } from './usersRepository';

export interface HistoryEntry {
  command: string;
  query: string | null;
  summary: string | null;
  success: boolean;
  createdAt: string;
}

export interface NewHistoryEntry {
  command: string;
  query?: string;
  summary?: string;
  success: boolean;
}

export interface HistoryStore {
  save(vkUserId: number, entry: NewHistoryEntry): void;
  latest(vkUserId: number, limit: number): HistoryEntry[];
}

export class HistoryRepository implements HistoryStore {
  constructor(private readonly db: Db) {}

  save(vkUserId: number, entry: NewHistoryEntry): void {
    this.db
      .insert(requests)
      .values({
        userId: ensureUserId(this.db, vkUserId),
        command: entry.command,
        query: entry.query ?? null,
        summary: entry.summary ?? null,
        success: entry.success,
      })
      .run();
  }

  /** Только записи этого пользователя — чужие запросы сюда не попадают. */
  latest(vkUserId: number, limit: number): HistoryEntry[] {
    const userId = findUserId(this.db, vkUserId);
    if (userId === undefined) return [];
    return this.db
      .select({
        command: requests.command,
        query: requests.query,
        summary: requests.summary,
        success: requests.success,
        createdAt: requests.createdAt,
      })
      .from(requests)
      .where(eq(requests.userId, userId))
      .orderBy(desc(requests.id))
      .limit(limit)
      .all();
  }
}

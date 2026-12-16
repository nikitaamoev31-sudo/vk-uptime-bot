import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const createdAt = () =>
  text('created_at')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`);

export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  vkId: integer('vk_id').notNull().unique(),
  createdAt: createdAt(),
});

/** История запросов пользователя к боту. */
export const requests = sqliteTable(
  'requests',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    command: text('command').notNull(),
    query: text('query'),
    summary: text('summary'),
    success: integer('success', { mode: 'boolean' }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('requests_user_idx').on(t.userId, t.id)],
);

/** Сайты на постоянном мониторинге. */
export const monitors = sqliteTable(
  'monitors',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    /** null — ещё ни разу не проверяли */
    isUp: integer('is_up', { mode: 'boolean' }),
    /** Сколько проверок подряд неудачны — падение подтверждаем со второй. */
    failStreak: integer('fail_streak').notNull().default(0),
    sslDaysLeft: integer('ssl_days_left'),
    lastCheckedAt: text('last_checked_at'),
    lastChangeAt: text('last_change_at'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('monitors_user_url_idx').on(t.userId, t.url)],
);

/** Результаты проверок — для аптайма и времени ответа. */
export const checks = sqliteTable(
  'checks',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    monitorId: integer('monitor_id')
      .notNull()
      .references(() => monitors.id, { onDelete: 'cascade' }),
    up: integer('up', { mode: 'boolean' }).notNull(),
    statusCode: integer('status_code'),
    responseMs: integer('response_ms').notNull(),
    error: text('error'),
    checkedAt: createdAt(),
  },
  (t) => [index('checks_monitor_idx').on(t.monitorId, t.checkedAt)],
);

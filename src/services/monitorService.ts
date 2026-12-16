import type { SiteChecker, SiteCheckResult } from '../api/types';
import type { MonitorStateUpdate, MonitorStore, MonitorWithOwner } from '../database/monitorRepository';
import type { Logger } from '../utils/logger';
import { formatDuration, parseDbTime, toDbTime } from '../utils/time';
import type { Notifier } from './notifier';

/** Сколько неудачных проверок подряд считать падением — защита от ложных тревог. */
export const FAILS_TO_CONFIRM_DOWN = 2;
export const SSL_WARNING_DAYS = 7;
const CONCURRENCY = 5;
const CHECKS_RETENTION_DAYS = 7;

export interface Transition {
  state: MonitorStateUpdate;
  message?: string;
}

/**
 * Чистая функция: по прошлому состоянию и новой проверке решает,
 * что сохранить и нужно ли написать пользователю.
 */
export function evaluateCheck(monitor: MonitorWithOwner, result: SiteCheckResult, now: Date): Transition {
  const nowDb = toDbTime(now);
  const sslDaysLeft = result.ssl?.daysLeft ?? monitor.sslDaysLeft ?? null;
  const messages: string[] = [];

  if (
    result.ssl &&
    result.ssl.daysLeft <= SSL_WARNING_DAYS &&
    (monitor.sslDaysLeft === null || monitor.sslDaysLeft > SSL_WARNING_DAYS)
  ) {
    messages.push(
      `🔐 ${monitor.url}: SSL-сертификат истекает через ${Math.max(result.ssl.daysLeft, 0)} дн. — продлите его.`,
    );
  }

  let state: MonitorStateUpdate;
  if (result.up) {
    if (monitor.isUp === false) {
      const downFor = monitor.lastChangeAt ? now.getTime() - parseDbTime(monitor.lastChangeAt).getTime() : 0;
      messages.push(
        `🟢 ${monitor.url} снова работает (${result.statusCode}, ${result.responseMs} мс). ` +
          `Был недоступен ${formatDuration(downFor)}.`,
      );
    }
    state = {
      isUp: true,
      failStreak: 0,
      sslDaysLeft,
      lastChangeAt: monitor.isUp === true ? monitor.lastChangeAt : nowDb,
    };
  } else {
    const failStreak = monitor.failStreak + 1;
    const confirmedDown = failStreak >= FAILS_TO_CONFIRM_DOWN;
    if (confirmedDown && monitor.isUp !== false) {
      messages.push(
        `🔴 ${monitor.url} недоступен: ${result.error ?? 'нет ответа'}. Сообщу, когда заработает.`,
      );
    }
    state = confirmedDown
      ? {
          isUp: false,
          failStreak,
          sslDaysLeft,
          lastChangeAt: monitor.isUp === false ? monitor.lastChangeAt : nowDb,
        }
      : { isUp: monitor.isUp, failStreak, sslDaysLeft, lastChangeAt: monitor.lastChangeAt };
  }

  return { state, message: messages.length ? messages.join('\n') : undefined };
}

async function inBatches<T>(items: T[], size: number, fn: (item: T) => Promise<void>): Promise<void> {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map(fn));
  }
}

export class MonitorService {
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly store: MonitorStore,
    private readonly checker: SiteChecker,
    private readonly notifier: Notifier,
    private readonly intervalMin: number,
    private readonly logger: Logger,
  ) {}

  /** Один проход: проверить все сайты, у которых подошёл срок. */
  async runDueChecks(now = new Date()): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      const due = this.store.due(this.intervalMin, now);
      await inBatches(due, CONCURRENCY, (monitor) => this.checkOne(monitor, now));
      const pruned = this.store.pruneChecks(CHECKS_RETENTION_DAYS, now);
      if (due.length || pruned)
        this.logger.debug(`Проверено сайтов: ${due.length}, удалено старых проверок: ${pruned}`);
      return due.length;
    } finally {
      this.running = false;
    }
  }

  private async checkOne(monitor: MonitorWithOwner, now: Date): Promise<void> {
    try {
      const result = await this.checker.check(monitor.url);
      const { state, message } = evaluateCheck(monitor, result, now);
      this.store.recordCheck(monitor.id, result, state, now);
      if (message) {
        await this.notifier.notify(monitor.vkUserId, message).catch((err: unknown) => {
          this.logger.warn(`Не удалось отправить уведомление пользователю ${monitor.vkUserId}`, err);
        });
      }
    } catch (err) {
      this.logger.error(`Ошибка проверки ${monitor.url}`, err);
    }
  }

  start(tickMs = 60_000): void {
    const tick = () =>
      void this.runDueChecks().catch((err: unknown) => this.logger.error('Ошибка планировщика', err));
    tick();
    this.timer = setInterval(tick, tickMs);
    this.logger.info(`Мониторинг запущен: проверка каждые ${this.intervalMin} мин`);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }
}

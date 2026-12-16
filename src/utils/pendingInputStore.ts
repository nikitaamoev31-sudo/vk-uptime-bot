/**
 * Помнит, какой параметр бот ждёт от пользователя
 * (например, после «/recipe» без названия бот спрашивает, что искать).
 * Хранится в памяти: после перезапуска бот просто спросит заново.
 */
export class PendingInputStore {
  private readonly pending = new Map<number, { command: string; expiresAt: number }>();

  constructor(private readonly ttlMs = 10 * 60 * 1000) {}

  set(userId: number, command: string): void {
    this.pending.set(userId, { command, expiresAt: Date.now() + this.ttlMs });
  }

  get(userId: number): string | undefined {
    const entry = this.pending.get(userId);
    if (!entry) return undefined;
    if (entry.expiresAt < Date.now()) {
      this.pending.delete(userId);
      return undefined;
    }
    return entry.command;
  }

  clear(userId: number): void {
    this.pending.delete(userId);
  }
}

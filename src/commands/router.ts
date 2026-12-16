import { ApiUnavailableError } from '../api/types';
import type { Logger } from '../utils/logger';
import { PendingInputStore } from '../utils/pendingInputStore';
import type { Command, CommandDeps } from './types';

const CANCEL_WORDS = new Set(['/cancel', 'отмена']);

export const MESSAGES = {
  apiUnavailable:
    'Внешний сервис проверки сейчас недоступен, получить информацию не удалось. Попробуйте через минуту.',
  internalError: 'Что-то пошло не так. Попробуйте ещё раз или напишите /help.',
  cancelled: 'Хорошо, отменил. Список команд — /help.',
  nothingToCancel: 'Отменять нечего. Список команд — /help.',
  unknown: (text: string) => `Команда «${text}» не поддерживается. Список доступных команд — /help.`,
};

/**
 * Разбирает сообщение, находит команду, спрашивает недостающий параметр,
 * проверяет ввод, вызывает команду и пишет историю. От VK не зависит.
 */
export class CommandRouter {
  private readonly byName = new Map<string, Command>();

  constructor(
    commands: Command[],
    private readonly deps: CommandDeps,
    private readonly logger: Logger,
    private readonly pending = new PendingInputStore(),
  ) {
    for (const command of commands) {
      for (const key of [command.name, ...command.aliases]) this.byName.set(key.toLowerCase(), command);
    }
  }

  async handle(userId: number, rawText: string | undefined): Promise<string> {
    const text = (rawText ?? '').trim();
    if (!text) return MESSAGES.unknown('пустое сообщение');

    const [head, ...rest] = text.split(/\s+/);
    const lowerHead = head.toLowerCase().replace(/[!,.?]+$/, '');

    if (CANCEL_WORDS.has(lowerHead)) {
      const had = this.pending.get(userId);
      this.pending.clear(userId);
      return had ? MESSAGES.cancelled : MESSAGES.nothingToCancel;
    }

    const command = this.byName.get(lowerHead);
    if (command) {
      this.pending.clear(userId);
      return this.run(userId, command, rest.join(' '));
    }

    // Пользователь отвечает на вопрос бота о параметре
    const awaited = this.pending.get(userId);
    const awaitedCommand = awaited ? this.byName.get(awaited) : undefined;
    if (awaitedCommand && !text.startsWith('/')) {
      return this.run(userId, awaitedCommand, text);
    }

    return MESSAGES.unknown(head.length > 30 ? `${head.slice(0, 30)}…` : head);
  }

  private async run(userId: number, command: Command, rawArg: string): Promise<string> {
    let arg = '';
    if (command.argument) {
      if (!rawArg.trim()) {
        this.pending.set(userId, command.name);
        return `${command.argument.prompt}\n(для отмены — /cancel)`;
      }
      const check = command.argument.validate(rawArg);
      if (!check.ok) {
        this.pending.set(userId, command.name);
        return `${check.error}\nПопробуйте ещё раз — просто пришлите новый вариант (или /cancel).`;
      }
      arg = check.value;
      this.pending.clear(userId);
    }

    this.logger.debug(`user=${userId} command=${command.name} arg="${arg}"`);
    try {
      const result = await command.execute({ userId, arg, deps: this.deps });
      if (command.savesHistory)
        this.saveHistory(userId, command.name, arg, result.summary, result.success ?? true);
      return result.text;
    } catch (err) {
      if (command.savesHistory) this.saveHistory(userId, command.name, arg, 'ошибка внешнего сервиса', false);
      if (err instanceof ApiUnavailableError) {
        this.logger.warn(err.message, err.cause);
        return MESSAGES.apiUnavailable;
      }
      this.logger.error(`Ошибка в команде ${command.name}`, err);
      return MESSAGES.internalError;
    }
  }

  /** Сбой записи истории не должен мешать пользователю получить ответ. */
  private saveHistory(
    userId: number,
    command: string,
    query: string,
    summary: string | undefined,
    success: boolean,
  ) {
    try {
      this.deps.history.save(userId, { command, query: query || undefined, summary, success });
    } catch (err) {
      this.logger.error('Не удалось сохранить запрос в историю', err);
    }
  }
}

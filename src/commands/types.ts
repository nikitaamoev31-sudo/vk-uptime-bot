import type { GlobalChecker, HostInfoProvider, SiteChecker } from '../api/types';
import type { HistoryStore } from '../database/historyRepository';
import type { MonitorStore } from '../database/monitorRepository';
import type { ValidationResult } from '../utils/validation';

export interface CommandDeps {
  siteChecker: SiteChecker;
  hostInfo: HostInfoProvider;
  globalChecker: GlobalChecker;
  history: HistoryStore;
  monitors: MonitorStore;
  historyLimit: number;
  maxMonitorsPerUser: number;
  monitorIntervalMin: number;
}

export interface CommandContext {
  userId: number;
  /** Проверенный параметр команды, если он нужен. */
  arg: string;
  deps: CommandDeps;
}

export interface CommandResult {
  text: string;
  /** Короткий итог для истории, например «доступен, 200, 340 мс». */
  summary?: string;
  /** false — команда отработала, но результат неуспешный (сайт лежит, API недоступно). */
  success?: boolean;
}

export interface Command {
  /** Основное имя, например /check */
  name: string;
  /** Русские и альтернативные варианты */
  aliases: string[];
  description: string;
  example?: string;
  /** Если задано — команда требует параметр, и бот спросит его, когда он не указан. */
  argument?: {
    prompt: string;
    validate(input: string): ValidationResult;
  };
  savesHistory: boolean;
  execute(ctx: CommandContext): Promise<CommandResult>;
}

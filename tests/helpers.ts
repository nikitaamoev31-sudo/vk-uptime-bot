import type {
  GlobalChecker,
  HostInfoProvider,
  NodeCheckResult,
  SiteChecker,
  SiteCheckResult,
} from '../src/api/types';
import { CommandRouter, createCommands } from '../src/commands';
import { createDatabase } from '../src/database/client';
import { HistoryRepository } from '../src/database/historyRepository';
import { MonitorRepository } from '../src/database/monitorRepository';
import { createLogger } from '../src/utils/logger';

export const silentLogger = createLogger('silent');

export function upResult(url: string, extra: Partial<SiteCheckResult> = {}): SiteCheckResult {
  return { url, up: true, statusCode: 200, responseMs: 120, ip: '93.184.216.34', ...extra };
}

export function downResult(url: string, error = 'сервер отклонил соединение'): SiteCheckResult {
  return { url, up: false, responseMs: 30, error };
}

/** Чекер, который отдаёт заранее заданные ответы по очереди. */
export class ScriptedChecker implements SiteChecker {
  calls: string[] = [];
  constructor(private readonly script: Array<(url: string) => SiteCheckResult>) {}
  async check(url: string): Promise<SiteCheckResult> {
    this.calls.push(url);
    const next = this.script.length > 1 ? this.script.shift()! : this.script[0];
    return next(url);
  }
}

export function setup(
  options: {
    checker?: SiteChecker;
    hostInfo?: HostInfoProvider;
    globalChecker?: GlobalChecker;
    maxMonitorsPerUser?: number;
  } = {},
) {
  const db = createDatabase(':memory:');
  const monitors = new MonitorRepository(db);
  const history = new HistoryRepository(db);
  const siteChecker = options.checker ?? new ScriptedChecker([(url) => upResult(url)]);
  const router = new CommandRouter(
    createCommands(),
    {
      siteChecker,
      hostInfo: options.hostInfo ?? {
        lookup: async (ip) => ({ ip, country: 'Нидерланды', city: 'Амстердам', provider: 'Example Hosting' }),
      },
      globalChecker: options.globalChecker ?? {
        checkFromNodes: async (): Promise<NodeCheckResult[]> => [
          { country: 'Germany', city: 'Frankfurt', up: true, responseMs: 80, statusCode: '200' },
          { country: 'USA', city: 'Los Angeles', up: false, message: 'Connection timed out' },
        ],
      },
      history,
      monitors,
      historyLimit: 10,
      maxMonitorsPerUser: options.maxMonitorsPerUser ?? 5,
      monitorIntervalMin: 5,
    },
    silentLogger,
  );
  return { router, monitors, history, siteChecker };
}

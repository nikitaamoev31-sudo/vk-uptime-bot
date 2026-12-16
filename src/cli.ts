import readline from 'node:readline/promises';
import { CheckHostProvider } from './api/checkHostProvider';
import { HttpSiteChecker } from './api/httpSiteChecker';
import { IpApiProvider } from './api/ipApiProvider';
import { CommandRouter, createCommands } from './commands';
import { createDatabase } from './database/client';
import { HistoryRepository } from './database/historyRepository';
import { MonitorRepository } from './database/monitorRepository';
import { MonitorService } from './services/monitorService';
import { loadConfig } from './utils/config';
import { createLogger } from './utils/logger';

/**
 * Консольный режим: те же команды, БД и мониторинг, но без VK.
 * Удобно для проверки и демонстрации без токена сообщества.
 * Пользователя можно сменить командой :user <id>, выйти — :q
 */
async function main(): Promise<void> {
  process.env.VK_TOKEN ||= 'cli-mode';
  const config = loadConfig();
  const logger = createLogger(process.env.LOG_LEVEL || 'warn');
  const db = createDatabase(process.env.DATABASE_PATH || './data/cli.db');

  const siteChecker = new HttpSiteChecker({ timeoutMs: config.httpTimeoutMs });
  const monitors = new MonitorRepository(db);
  const router = new CommandRouter(
    createCommands(),
    {
      siteChecker,
      hostInfo: new IpApiProvider(config.ipApiBaseUrl, config.httpTimeoutMs),
      globalChecker: new CheckHostProvider({
        baseUrl: config.checkHostBaseUrl,
        nodes: config.checkHostNodes,
        timeoutMs: config.httpTimeoutMs,
      }),
      history: new HistoryRepository(db),
      monitors,
      historyLimit: config.historyLimit,
      maxMonitorsPerUser: config.maxMonitorsPerUser,
      monitorIntervalMin: config.monitorIntervalMin,
    },
    logger,
  );

  const monitoring = new MonitorService(
    monitors,
    siteChecker,
    { notify: async (user, text) => console.log(`\n[уведомление для ${user}]\n${text}\n`) },
    config.monitorIntervalMin,
    logger,
  );
  monitoring.start();

  let userId = 1;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log(
    'Консольный режим бота. Пишите команды как в VK (/help). :user <id> — сменить пользователя, :q — выход.\n',
  );

  for await (const line of rl) {
    const text = line.trim();
    if (text === ':q') break;
    const switchUser = /^:user\s+(\d+)$/.exec(text);
    if (switchUser) {
      userId = Number(switchUser[1]);
      console.log(`Теперь вы пользователь ${userId}\n`);
    } else if (text) {
      console.log(`\n${await router.handle(userId, text)}\n`);
    }
    rl.setPrompt(`[${userId}] > `);
    rl.prompt();
  }
  rl.close();
  monitoring.stop();
  process.exit(0);
}

main().catch((err: unknown) => {
  console.error('Ошибка:', err instanceof Error ? err.message : err);
  process.exit(1);
});

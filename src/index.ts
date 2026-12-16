import { CheckHostProvider } from './api/checkHostProvider';
import { HttpSiteChecker } from './api/httpSiteChecker';
import { IpApiProvider } from './api/ipApiProvider';
import { VkBot } from './bot/vkBot';
import { CommandRouter, createCommands } from './commands';
import { createDatabase } from './database/client';
import { HistoryRepository } from './database/historyRepository';
import { MonitorRepository } from './database/monitorRepository';
import { MonitorService } from './services/monitorService';
import { loadConfig } from './utils/config';
import { createLogger } from './utils/logger';

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config.logLevel);

  const db = createDatabase(config.databasePath);
  logger.info(`База данных: ${config.databasePath}`);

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

  const bot = new VkBot(config.vkToken, router, logger);
  const monitoring = new MonitorService(monitors, siteChecker, bot, config.monitorIntervalMin, logger);

  await bot.start();
  monitoring.start();

  const shutdown = async () => {
    monitoring.stop();
    await bot.stop();
    logger.info('Бот остановлен');
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err: unknown) => {
  console.error('Не удалось запустить бота:', err instanceof Error ? err.message : err);
  process.exit(1);
});

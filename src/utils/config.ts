import 'dotenv/config';

export interface AppConfig {
  vkToken: string;
  databasePath: string;
  logLevel: string;
  historyLimit: number;
  httpTimeoutMs: number;
  /** Как часто проверять сайты из мониторинга. */
  monitorIntervalMin: number;
  /** Сколько сайтов один пользователь может поставить на мониторинг. */
  maxMonitorsPerUser: number;
  ipApiBaseUrl: string;
  checkHostBaseUrl: string;
  checkHostNodes: number;
}

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Не задана переменная окружения ${name}. Смотрите .env.example`);
  return value;
}

function positiveNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Переменная ${name} должна быть положительным числом, сейчас: "${raw}"`);
  }
  return value;
}

export function loadConfig(): AppConfig {
  return {
    vkToken: required('VK_TOKEN'),
    databasePath: process.env.DATABASE_PATH?.trim() || './data/bot.db',
    logLevel: process.env.LOG_LEVEL?.trim() || 'info',
    historyLimit: positiveNumber('HISTORY_LIMIT', 10),
    httpTimeoutMs: positiveNumber('HTTP_TIMEOUT_MS', 10000),
    monitorIntervalMin: positiveNumber('MONITOR_INTERVAL_MIN', 5),
    maxMonitorsPerUser: positiveNumber('MAX_MONITORS_PER_USER', 5),
    ipApiBaseUrl: process.env.IP_API_BASE_URL?.trim() || 'http://ip-api.com',
    checkHostBaseUrl: process.env.CHECK_HOST_BASE_URL?.trim() || 'https://check-host.net',
    checkHostNodes: positiveNumber('CHECK_HOST_NODES', 4),
  };
}

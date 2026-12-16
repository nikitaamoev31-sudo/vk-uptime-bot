const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 } as const;
export type LogLevel = keyof typeof LEVELS;

export interface Logger {
  debug(message: string, meta?: unknown): void;
  info(message: string, meta?: unknown): void;
  warn(message: string, meta?: unknown): void;
  error(message: string, meta?: unknown): void;
}

export function createLogger(level: string = 'info'): Logger {
  const min = LEVELS[(level as LogLevel) in LEVELS ? (level as LogLevel) : 'info'];

  const write = (lvl: Exclude<LogLevel, 'silent'>, message: string, meta?: unknown) => {
    if (LEVELS[lvl] < min) return;
    const line = `${new Date().toISOString()} [${lvl.toUpperCase()}] ${message}`;
    const out = lvl === 'error' || lvl === 'warn' ? console.error : console.log;
    if (meta === undefined) out(line);
    else out(line, meta instanceof Error ? meta.message : meta);
  };

  return {
    debug: (m, meta) => write('debug', m, meta),
    info: (m, meta) => write('info', m, meta),
    warn: (m, meta) => write('warn', m, meta),
    error: (m, meta) => write('error', m, meta),
  };
}

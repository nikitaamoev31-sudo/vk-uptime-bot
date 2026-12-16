export interface SslInfo {
  validTo: Date;
  daysLeft: number;
  issuer?: string;
}

export interface SiteCheckResult {
  url: string;
  up: boolean;
  statusCode?: number;
  responseMs: number;
  /** Человекочитаемая причина, если сайт недоступен. */
  error?: string;
  ip?: string;
  ssl?: SslInfo;
}

export interface HostInfo {
  ip: string;
  country?: string;
  city?: string;
  provider?: string;
}

export interface NodeCheckResult {
  country: string;
  city: string;
  up: boolean;
  responseMs?: number;
  statusCode?: string;
  message?: string;
}

/** Проверка сайта с сервера бота. */
export interface SiteChecker {
  check(url: string): Promise<SiteCheckResult>;
}

/** Сведения о хостинге по IP или домену. */
export interface HostInfoProvider {
  lookup(hostOrIp: string): Promise<HostInfo | null>;
}

/** Проверка доступности из разных стран. */
export interface GlobalChecker {
  checkFromNodes(url: string): Promise<NodeCheckResult[]>;
}

/** Внешний сервис недоступен или ответил неожиданно. */
export class ApiUnavailableError extends Error {
  constructor(
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'ApiUnavailableError';
  }
}

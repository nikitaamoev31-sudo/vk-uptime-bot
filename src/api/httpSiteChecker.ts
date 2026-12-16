import tls from 'node:tls';
import { dnsResolver, resolvePublicHost, Resolver, UnsafeTargetError } from '../utils/network';
import type { SiteChecker, SiteCheckResult, SslInfo } from './types';

const MAX_REDIRECTS = 5;
const USER_AGENT = 'vk-uptime-bot/1.0 (+site availability check)';

export interface HttpCheckerOptions {
  timeoutMs: number;
  fetchFn?: typeof fetch;
  resolver?: Resolver;
  sslReader?: (host: string, timeoutMs: number) => Promise<SslInfo | undefined>;
}

/** Срок действия SSL-сертификата — читаем прямо из TLS-рукопожатия. */
export function readSslCertificate(host: string, timeoutMs: number): Promise<SslInfo | undefined> {
  return new Promise((resolve) => {
    const socket = tls.connect({ host, port: 443, servername: host, rejectUnauthorized: false });
    const done = (value?: SslInfo) => {
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(timeoutMs, () => done());
    socket.once('error', () => done());
    socket.once('secureConnect', () => {
      const cert = socket.getPeerCertificate();
      if (!cert?.valid_to) return done();
      const validTo = new Date(cert.valid_to);
      const issuer = Array.isArray(cert.issuer?.O) ? cert.issuer.O[0] : cert.issuer?.O;
      done({ validTo, daysLeft: Math.floor((validTo.getTime() - Date.now()) / 86_400_000), issuer });
    });
  });
}

function describeNetworkError(err: unknown): string {
  const cause = (err as { cause?: { code?: string } })?.cause?.code ?? (err as { name?: string })?.name;
  switch (cause) {
    case 'TimeoutError':
    case 'AbortError':
      return 'сайт не ответил вовремя (таймаут)';
    case 'ENOTFOUND':
      return 'домен не найден';
    case 'ECONNREFUSED':
      return 'сервер отклонил соединение';
    case 'ECONNRESET':
      return 'соединение сброшено';
    case 'CERT_HAS_EXPIRED':
      return 'SSL-сертификат истёк';
    case 'DEPTH_ZERO_SELF_SIGNED_CERT':
    case 'SELF_SIGNED_CERT_IN_CHAIN':
      return 'самоподписанный SSL-сертификат';
    case 'ERR_TLS_CERT_ALTNAME_INVALID':
      return 'SSL-сертификат выдан на другой домен';
    default:
      return 'не удалось подключиться';
  }
}

/**
 * GET-запрос к сайту. Редиректы проходим вручную, чтобы каждый новый адрес
 * тоже проверить на SSRF (редирект на localhost не пройдёт).
 */
export class HttpSiteChecker implements SiteChecker {
  private readonly fetchFn: typeof fetch;
  private readonly resolver: Resolver;
  private readonly sslReader: NonNullable<HttpCheckerOptions['sslReader']>;

  constructor(private readonly options: HttpCheckerOptions) {
    this.fetchFn = options.fetchFn ?? fetch;
    this.resolver = options.resolver ?? dnsResolver;
    this.sslReader = options.sslReader ?? readSslCertificate;
  }

  async check(url: string): Promise<SiteCheckResult> {
    const started = performance.now();
    const elapsed = () => Math.round(performance.now() - started);
    let current = new URL(url);
    let ip: string | undefined;

    try {
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        ip = await resolvePublicHost(current.hostname, this.resolver);
        const response = await this.fetchFn(current, {
          method: 'GET',
          redirect: 'manual',
          headers: { 'User-Agent': USER_AGENT },
          signal: AbortSignal.timeout(this.options.timeoutMs),
        });
        await response.body?.cancel().catch(() => undefined);

        const location = response.headers.get('location');
        if (response.status >= 300 && response.status < 400 && location) {
          current = new URL(location, current);
          continue;
        }

        const ssl = current.protocol === 'https:' ? await this.sslReader(current.hostname, 5000) : undefined;
        const up = response.status < 400;
        return {
          url,
          up,
          statusCode: response.status,
          responseMs: elapsed(),
          error: up ? undefined : `сервер ответил ошибкой ${response.status}`,
          ip,
          ssl,
        };
      }
      return { url, up: false, responseMs: elapsed(), error: 'слишком много перенаправлений', ip };
    } catch (err) {
      const message = err instanceof UnsafeTargetError ? err.message : describeNetworkError(err);
      return { url, up: false, responseMs: elapsed(), error: message, ip };
    }
  }
}

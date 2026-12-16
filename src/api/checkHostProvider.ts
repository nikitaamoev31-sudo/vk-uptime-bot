import { ApiUnavailableError, GlobalChecker, NodeCheckResult } from './types';

/**
 * check-host.net: https://check-host.net/about/api
 * 1) GET /check-http?host=...&max_nodes=N → request_id и список узлов
 * 2) GET /check-result/{request_id} — опрашиваем, пока узлы не ответят
 */
interface StartResponse {
  ok?: number;
  error?: string;
  request_id?: string;
  /** узел → [код страны, страна, город, ip, ASN] */
  nodes?: Record<string, [string, string, string, string?, string?]>;
}

/** узел → null (ещё проверяет) | [[успех 1/0, время в секундах, сообщение, HTTP-код, ip]] */
type ResultResponse = Record<
  string,
  Array<[number, number | null, string | null, string | null, string | null] | null> | null
>;

export interface CheckHostOptions {
  baseUrl: string;
  nodes: number;
  timeoutMs: number;
  pollIntervalMs?: number;
  maxWaitMs?: number;
  fetchFn?: typeof fetch;
}

export class CheckHostProvider implements GlobalChecker {
  private readonly fetchFn: typeof fetch;

  constructor(private readonly options: CheckHostOptions) {
    this.fetchFn = options.fetchFn ?? fetch;
  }

  private async getJson<T>(path: string): Promise<T> {
    try {
      const response = await this.fetchFn(`${this.options.baseUrl}${path}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
      if (!response.ok) throw new ApiUnavailableError(`check-host.net вернул статус ${response.status}`);
      return (await response.json()) as T;
    } catch (err) {
      if (err instanceof ApiUnavailableError) throw err;
      throw new ApiUnavailableError('check-host.net не отвечает', err);
    }
  }

  async checkFromNodes(url: string): Promise<NodeCheckResult[]> {
    const start = await this.getJson<StartResponse>(
      `/check-http?host=${encodeURIComponent(url)}&max_nodes=${this.options.nodes}`,
    );
    if (!start.request_id || !start.nodes) {
      throw new ApiUnavailableError(
        `check-host.net не принял проверку${start.error ? `: ${start.error}` : ''}`,
      );
    }

    const pollMs = this.options.pollIntervalMs ?? 2000;
    const deadline = Date.now() + (this.options.maxWaitMs ?? 20000);
    let results: ResultResponse = {};
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, pollMs));
      results = await this.getJson<ResultResponse>(`/check-result/${start.request_id}`);
      if (Object.keys(start.nodes).every((node) => results[node] != null)) break;
    }

    return Object.entries(start.nodes).map(([node, [, country, city]]) => {
      const row = results[node]?.[0];
      if (!row) return { country, city, up: false, message: 'узел не успел ответить' };
      const [success, seconds, message, code] = row;
      return {
        country,
        city,
        up: success === 1,
        responseMs: seconds != null ? Math.round(seconds * 1000) : undefined,
        statusCode: code ?? undefined,
        message: message ?? undefined,
      };
    });
  }
}

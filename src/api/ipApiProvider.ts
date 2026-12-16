import { ApiUnavailableError, HostInfo, HostInfoProvider } from './types';

/** Ответ ip-api.com: https://ip-api.com/docs/api:json */
interface IpApiResponse {
  status: 'success' | 'fail';
  message?: string;
  query?: string;
  country?: string;
  city?: string;
  isp?: string;
  org?: string;
}

export class IpApiProvider implements HostInfoProvider {
  constructor(
    private readonly baseUrl: string,
    private readonly timeoutMs: number,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async lookup(hostOrIp: string): Promise<HostInfo | null> {
    const url = `${this.baseUrl}/json/${encodeURIComponent(hostOrIp)}?fields=status,message,query,country,city,isp,org&lang=ru`;
    let body: IpApiResponse;
    try {
      const response = await this.fetchFn(url, { signal: AbortSignal.timeout(this.timeoutMs) });
      if (response.status === 429) throw new ApiUnavailableError('ip-api.com: превышен лимит запросов');
      if (!response.ok) throw new ApiUnavailableError(`ip-api.com вернул статус ${response.status}`);
      body = (await response.json()) as IpApiResponse;
    } catch (err) {
      if (err instanceof ApiUnavailableError) throw err;
      throw new ApiUnavailableError('ip-api.com не отвечает', err);
    }
    if (body.status !== 'success' || !body.query) return null;
    return { ip: body.query, country: body.country, city: body.city, provider: body.org || body.isp };
  }
}

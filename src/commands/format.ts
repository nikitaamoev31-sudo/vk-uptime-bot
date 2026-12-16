import type { HostInfo, NodeCheckResult, SiteCheckResult } from '../api/types';
import type { HistoryEntry } from '../database/historyRepository';
import type { MonitorStats } from '../database/monitorRepository';
import { clip, joinLines, plural } from '../utils/text';
import { formatDuration, parseDbTime } from '../utils/time';

export function speedLabel(ms: number): string {
  if (ms < 500) return 'быстро';
  if (ms < 1500) return 'нормально';
  if (ms < 4000) return 'медленно';
  return 'очень медленно';
}

export function sslLine(result: SiteCheckResult): string | undefined {
  if (!result.ssl) return result.url.startsWith('https:') ? undefined : '🔓 Сайт без HTTPS';
  const { daysLeft, validTo, issuer } = result.ssl;
  const date = validTo.toLocaleDateString('ru-RU');
  const by = issuer ? `, выдан ${issuer}` : '';
  if (daysLeft < 0) return `🔐 SSL истёк ${date}${by}`;
  const mark = daysLeft <= 7 ? '⚠️' : '🔐';
  return `${mark} SSL действует до ${date} (осталось ${daysLeft} дн.${by})`;
}

export function hostLine(host: HostInfo | null): string | undefined {
  if (!host) return undefined;
  const place = [host.country, host.city].filter(Boolean).join(', ');
  return `🌍 Сервер: ${host.ip}${place ? ` — ${place}` : ''}${host.provider ? `, ${host.provider}` : ''}`;
}

export function summarizeCheck(result: SiteCheckResult): string {
  return result.up
    ? `доступен, ${result.statusCode}, ${result.responseMs} мс`
    : `недоступен: ${result.error ?? 'нет ответа'}`;
}

export function formatCheck(result: SiteCheckResult, host: HostInfo | null, hostError?: string): string {
  const status = result.up
    ? `✅ ${result.url} доступен\nКод ответа: ${result.statusCode}\nВремя ответа: ${result.responseMs} мс (${speedLabel(result.responseMs)})`
    : `❌ ${result.url} недоступен\nПричина: ${result.error ?? 'нет ответа'}${result.statusCode ? `\nКод ответа: ${result.statusCode}` : ''}`;
  return joinLines([
    status,
    sslLine(result),
    hostLine(host) ?? hostError,
    '',
    'Следить за сайтом постоянно: /watch ' + result.url,
  ]);
}

export function formatNodes(url: string, nodes: NodeCheckResult[]): string {
  const upCount = nodes.filter((n) => n.up).length;
  const lines = nodes.map((n) => {
    const where = [n.country, n.city].filter(Boolean).join(', ');
    return n.up
      ? `✅ ${where} — ${n.statusCode ?? 'OK'}, ${n.responseMs ?? '?'} мс`
      : `❌ ${where} — ${n.message ?? 'нет ответа'}`;
  });
  const verdict =
    upCount === nodes.length
      ? 'Сайт доступен из всех стран проверки.'
      : upCount === 0
        ? 'Сайт не открывается ни из одной страны — похоже, он упал.'
        : 'Сайт доступен не везде — возможна блокировка или проблема у части провайдеров.';
  return clip(
    joinLines([`Проверка ${url} из разных стран (${upCount}/${nodes.length}):`, '', ...lines, '', verdict]),
  );
}

function statusOf(m: MonitorStats): string {
  if (m.isUp === null) return '⏳ ждёт первой проверки';
  const since = m.lastChangeAt
    ? ` ${formatDuration(Date.now() - parseDbTime(m.lastChangeAt).getTime())}`
    : '';
  return m.isUp ? `🟢 работает${since}` : `🔴 не работает${since}`;
}

export function formatMonitorList(list: MonitorStats[], intervalMin: number, max: number): string {
  if (list.length === 0) {
    return 'Вы пока не следите ни за одним сайтом. Добавьте: /watch example.com';
  }
  const blocks = list.map((m, i) =>
    joinLines([
      `${i + 1}. ${m.url}`,
      `   ${statusOf(m)}`,
      m.uptime24h !== null &&
        `   Аптайм за 24 ч: ${m.uptime24h.toFixed(m.uptime24h === 100 ? 0 : 1)}% (${m.checks24h} ${plural(m.checks24h, ['проверка', 'проверки', 'проверок'])})`,
      m.avgResponseMs !== null && `   Среднее время ответа: ${m.avgResponseMs} мс`,
      m.sslDaysLeft !== null && `   SSL: осталось ${m.sslDaysLeft} дн.`,
    ]),
  );
  return clip(
    joinLines([
      `Ваши сайты (${list.length}/${max}), проверка каждые ${intervalMin} мин:`,
      '',
      blocks.join('\n\n'),
      '',
      'Убрать сайт: /unwatch <номер>',
    ]),
  );
}

export function formatHistory(entries: HistoryEntry[]): string {
  if (entries.length === 0) return 'Сохранённых запросов пока нет. Попробуйте: /check example.com';
  const lines = entries.map((e, i) => {
    const mark = e.success ? '✅' : '❌';
    return `${i + 1}. ${mark} ${e.createdAt} — ${e.command}${e.query ? ` ${e.query}` : ''}${e.summary ? `\n   ${e.summary}` : ''}`;
  });
  return clip(joinLines(['Ваши последние запросы (время UTC):', '', ...lines]));
}

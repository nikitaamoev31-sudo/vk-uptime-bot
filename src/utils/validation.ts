export type ValidationResult = { ok: true; value: string } | { ok: false; error: string };

const MAX_URL_LENGTH = 200;

/**
 * Приводит ввод к URL: добавляет https://, убирает пробелы, проверяет домен.
 * Адреса внутренних сетей отсекаются отдельно — в utils/network.ts, после DNS.
 */
export function validateUrl(input: string): ValidationResult {
  let raw = input.trim();
  if (!raw) return { ok: false, error: 'Адрес пустой.' };
  if (raw.length > MAX_URL_LENGTH)
    return { ok: false, error: `Адрес слишком длинный — максимум ${MAX_URL_LENGTH} символов.` };
  if (/\s/.test(raw)) return { ok: false, error: 'В адресе не должно быть пробелов.' };
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = `https://${raw}`;

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return {
      ok: false,
      error: 'Не похоже на адрес сайта. Пример: example.com или https://example.com/health',
    };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, error: 'Проверяю только сайты по http и https.' };
  }
  if (url.username || url.password) {
    return { ok: false, error: 'Не присылайте адреса с логином и паролем — так их видно в истории.' };
  }
  const host = url.hostname;
  const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':');
  if (!isIp && !/^([a-z0-9-]+\.)+[a-z0-9-]{2,}$/i.test(host)) {
    return { ok: false, error: `«${host}» — не похоже на домен. Пример: example.com` };
  }
  url.hash = '';
  return { ok: true, value: url.toString() };
}

export function validatePositiveIndex(input: string): ValidationResult {
  const value = input.trim();
  if (!/^\d{1,3}$/.test(value) || Number(value) < 1) {
    return { ok: false, error: 'Нужен номер сайта из /list, например: 2' };
  }
  return { ok: true, value };
}

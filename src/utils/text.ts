/** Лимит VK на длину сообщения — 4096 символов, берём с запасом. */
export const VK_MESSAGE_LIMIT = 4000;

export function clip(text: string, limit = VK_MESSAGE_LIMIT): string {
  return text.length <= limit ? text : `${text.slice(0, limit - 1).trimEnd()}…`;
}

export function joinLines(lines: Array<string | undefined | false>): string {
  return lines.filter((l): l is string => typeof l === 'string').join('\n');
}

/** plural(3, ['проверка', 'проверки', 'проверок']) → 'проверки' */
export function plural(n: number, forms: [string, string, string]): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

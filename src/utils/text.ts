/** Лимит VK на длину сообщения — 4096 символов, берём с запасом. */
export const VK_MESSAGE_LIMIT = 4000;

export function clip(text: string, limit = VK_MESSAGE_LIMIT): string {
  return text.length <= limit ? text : `${text.slice(0, limit - 1).trimEnd()}…`;
}

export function joinLines(lines: Array<string | undefined | false>): string {
  return lines.filter((l): l is string => typeof l === 'string').join('\n');
}

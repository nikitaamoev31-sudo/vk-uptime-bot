/** SQLite CURRENT_TIMESTAMP хранит время в UTC без зоны: "2026-12-16 19:31:27". */
export function parseDbTime(value: string): Date {
  return new Date(`${value.replace(' ', 'T')}Z`);
}

export function toDbTime(date: Date): string {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

export function formatDuration(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60000));
  if (minutes < 60) return `${minutes} мин`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours < 24) return rest ? `${hours} ч ${rest} мин` : `${hours} ч`;
  const days = Math.floor(hours / 24);
  return `${days} дн ${hours % 24} ч`;
}

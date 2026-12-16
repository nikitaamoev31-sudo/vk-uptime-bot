/** Отправка сообщений по инициативе бота (не в ответ на команду). */
export interface Notifier {
  notify(vkUserId: number, text: string): Promise<void>;
}

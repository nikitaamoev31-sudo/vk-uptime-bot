import { evaluateCheck } from '../services/monitorService';
import { validateUrl } from '../utils/validation';
import { summarizeCheck } from './format';
import type { Command } from './types';

export const watchCommand: Command = {
  name: '/watch',
  aliases: ['следить', 'мониторинг'],
  description: 'постоянный мониторинг: напишу, если сайт упадёт',
  example: '/watch mysite.ru',
  argument: {
    prompt: 'За каким сайтом следить? Пришлите адрес, например: mysite.ru',
    validate: validateUrl,
  },
  savesHistory: true,
  async execute({ userId, arg, deps }) {
    const added = deps.monitors.add(userId, arg, deps.maxMonitorsPerUser);
    if (!added.ok) {
      const text =
        added.reason === 'duplicate'
          ? `Вы уже следите за ${arg}. Список — /list`
          : `Можно следить максимум за ${deps.maxMonitorsPerUser} сайтами. Уберите лишний: /unwatch <номер>`;
      return { text, summary: 'не добавлен', success: false };
    }

    // Сразу проверяем, чтобы пользователь видел текущее состояние
    const first = await deps.siteChecker.check(arg);
    const checkedAt = new Date();
    const { state } = evaluateCheck({ ...added.monitor, vkUserId: userId }, first, checkedAt);
    deps.monitors.recordCheck(added.monitor.id, first, state, checkedAt);
    const now = first.up
      ? `Сейчас сайт работает: ${first.statusCode}, ${first.responseMs} мс.`
      : `⚠️ Сейчас сайт не отвечает: ${first.error ?? 'нет ответа'}. Если так и останется — пришлю уведомление.`;
    return {
      text: `Добавил ${arg} в мониторинг. Проверяю каждые ${deps.monitorIntervalMin} мин и напишу, если он упадёт или восстановится.\n${now}`,
      summary: `добавлен в мониторинг; ${summarizeCheck(first)}`,
    };
  },
};

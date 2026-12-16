import { validatePositiveIndex } from '../utils/validation';
import type { Command } from './types';

export const unwatchCommand: Command = {
  name: '/unwatch',
  aliases: ['убрать', 'удалить'],
  description: 'убрать сайт из мониторинга по номеру из /list',
  example: '/unwatch 1',
  argument: {
    prompt: 'Какой сайт убрать? Пришлите номер из /list, например: 1',
    validate: validatePositiveIndex,
  },
  savesHistory: true,
  async execute({ userId, arg, deps }) {
    const removed = deps.monitors.removeByPosition(userId, Number(arg));
    return removed
      ? { text: `Больше не слежу за ${removed.url}.`, summary: `убран ${removed.url}` }
      : {
          text: `Сайта под номером ${arg} нет. Посмотрите номера в /list`,
          summary: 'не найден',
          success: false,
        };
  },
};

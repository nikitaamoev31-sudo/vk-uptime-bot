import { validateUrl } from '../utils/validation';
import { formatNodes } from './format';
import type { Command } from './types';

export const worldCommand: Command = {
  name: '/world',
  aliases: ['мир', 'страны'],
  description: 'доступность сайта из разных стран',
  example: '/world github.com',
  argument: {
    prompt: 'Адрес сайта для проверки из разных стран, например: github.com',
    validate: validateUrl,
  },
  savesHistory: true,
  async execute({ arg, deps }) {
    // Запрос к сайту делают узлы check-host.net, а не сервер бота
    const nodes = await deps.globalChecker.checkFromNodes(arg);
    if (nodes.length === 0) {
      return {
        text: 'Сервис проверки не вернул ни одного узла. Попробуйте позже.',
        summary: 'нет данных',
        success: false,
      };
    }
    const upCount = nodes.filter((n) => n.up).length;
    return {
      text: formatNodes(arg, nodes),
      summary: `доступен из ${upCount} из ${nodes.length} стран`,
      success: upCount > 0,
    };
  },
};

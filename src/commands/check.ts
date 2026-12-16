import { ApiUnavailableError } from '../api/types';
import { validateUrl } from '../utils/validation';
import { formatCheck, summarizeCheck } from './format';
import type { Command } from './types';

export const checkCommand: Command = {
  name: '/check',
  aliases: ['проверить', 'проверка'],
  description: 'разовая проверка сайта: ответ, скорость, SSL, хостинг',
  example: '/check vk.com',
  argument: {
    prompt: 'Какой сайт проверить? Пришлите адрес, например: vk.com',
    validate: validateUrl,
  },
  savesHistory: true,
  async execute({ arg, deps }) {
    const result = await deps.siteChecker.check(arg);

    // Хостинг — дополнительная информация: если ip-api недоступен, проверка всё равно полезна
    let host = null;
    let hostError: string | undefined;
    if (result.ip) {
      try {
        host = await deps.hostInfo.lookup(result.ip);
      } catch (err) {
        if (!(err instanceof ApiUnavailableError)) throw err;
        hostError = '🌍 Данные о сервере сейчас недоступны';
      }
    }
    return {
      text: formatCheck(result, host, hostError),
      summary: summarizeCheck(result),
      success: result.up,
    };
  },
};

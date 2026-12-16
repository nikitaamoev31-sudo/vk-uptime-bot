import { joinLines } from '../utils/text';
import type { Command } from './types';

export function createHelpCommand(getCommands: () => Command[]): Command {
  return {
    name: '/help',
    aliases: ['помощь', 'начать', '/start', 'start'],
    description: 'список команд',
    savesHistory: false,
    async execute() {
      const lines = getCommands().map((c) => {
        const alias = c.aliases.find((a) => /^[а-яё]/i.test(a));
        const example = c.example ? ` Пример: ${c.example}` : '';
        return `${c.name}${alias ? ` (${alias})` : ''} — ${c.description}.${example}`;
      });
      return {
        text: joinLines([
          'Я слежу за доступностью сайтов. Команды:',
          '',
          ...lines,
          '',
          'Адрес можно писать без https://. Если не указать параметр, я его спрошу.',
        ]),
      };
    },
  };
}

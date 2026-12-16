import { formatHistory } from './format';
import type { Command } from './types';

export const historyCommand: Command = {
  name: '/history',
  aliases: ['история'],
  description: 'ваши последние запросы',
  savesHistory: false,
  async execute({ userId, deps }) {
    return { text: formatHistory(deps.history.latest(userId, deps.historyLimit)) };
  },
};

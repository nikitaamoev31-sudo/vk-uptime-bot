import { formatMonitorList } from './format';
import type { Command } from './types';

export const listCommand: Command = {
  name: '/list',
  aliases: ['список', 'сайты'],
  description: 'мои сайты: статус, аптайм за сутки, SSL',
  savesHistory: false,
  async execute({ userId, deps }) {
    return {
      text: formatMonitorList(deps.monitors.list(userId), deps.monitorIntervalMin, deps.maxMonitorsPerUser),
    };
  },
};

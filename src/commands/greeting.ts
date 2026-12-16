import type { Command } from './types';

export const greetingCommand: Command = {
  name: '/hello-world',
  aliases: ['привет', 'hello'],
  description: 'приветствие',
  savesHistory: false,
  async execute() {
    return {
      text: 'Привет! Я проверяю, работают ли сайты, и сообщаю, если какой-то упал. Начните с /check example.com или откройте /help',
    };
  },
};

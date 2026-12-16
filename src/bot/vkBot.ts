import { getRandomId, VK } from 'vk-io';
import type { CommandRouter } from '../commands';
import type { Notifier } from '../services/notifier';
import type { Logger } from '../utils/logger';

/** Подключение к VK через Bots Long Poll API: приём сообщений и отправка ответов и уведомлений. */
export class VkBot implements Notifier {
  private readonly vk: VK;

  constructor(
    token: string,
    private readonly router: CommandRouter,
    private readonly logger: Logger,
  ) {
    this.vk = new VK({ token });

    this.vk.updates.on('message_new', async (context) => {
      if (context.isOutbox || context.isGroup) return;
      try {
        const reply = await this.router.handle(context.senderId, context.text);
        await context.send(reply, { dont_parse_links: 1 });
      } catch (err) {
        this.logger.error(`Не удалось ответить пользователю ${context.senderId}`, err);
      }
    });
  }

  async notify(vkUserId: number, text: string): Promise<void> {
    await this.vk.api.messages.send({
      user_id: vkUserId,
      random_id: getRandomId(),
      message: text,
      dont_parse_links: 1,
    });
  }

  async start(): Promise<void> {
    await this.vk.updates.start();
    this.logger.info('Бот запущен и слушает сообщения сообщества');
  }

  async stop(): Promise<void> {
    await this.vk.updates.stop();
  }
}

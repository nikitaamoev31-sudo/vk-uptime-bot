import { checkCommand } from './check';
import { greetingCommand } from './greeting';
import { createHelpCommand } from './help';
import { historyCommand } from './history';
import { listCommand } from './list';
import type { Command } from './types';
import { unwatchCommand } from './unwatch';
import { watchCommand } from './watch';
import { worldCommand } from './world';

/** Новая команда добавляется одной строкой в этот список. */
export function createCommands(): Command[] {
  const commands: Command[] = [];
  commands.push(
    createHelpCommand(() => commands.filter((c) => c !== greetingCommand)),
    checkCommand,
    worldCommand,
    watchCommand,
    listCommand,
    unwatchCommand,
    historyCommand,
    greetingCommand,
  );
  return commands;
}

export { CommandRouter } from './router';
export type { Command, CommandDeps } from './types';

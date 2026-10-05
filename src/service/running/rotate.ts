import { closeSync, openSync, writeSync } from 'node:fs';
import { Command, InvalidArgumentError } from 'commander';
import { rotateToken, type Terminal } from '../serving/serviceAccount';
import { fail } from './failing';

const DAYS = 90;

const days = (raw: string): number => {
  const read = Number(raw);

  if (!Number.isInteger(read) || read < 1) throw new InvalidArgumentError('Give a whole number of days.');
  return read;
};

/** The controlling terminal itself: a redirected stdout, a pipe or a container's log cannot reach it. */
const theTerminal = (): Terminal => {
  const held = openSync('/dev/tty', 'w');

  return { write: (text) => void writeSync(held, text), close: () => closeSync(held) };
};

const program = new Command()
  .name('rotate-token')
  .description('Rotate REBASED_SERVICE_ACCOUNT_TOKEN and print the new one to this terminal, once')
  .option('-d, --days <days>', 'How many days from today the new token answers for', days, DAYS)
  .parse();

await rotateToken(program.opts<{ days: number }>().days, theTerminal).catch(fail);

import { Command, InvalidArgumentError } from 'commander';
import { rotateToken } from '../serving/serviceAccount';
import { fail, theTerminal } from './failing';

const DAYS = 90;

const days = (raw: string): number => {
  const read = Number(raw);

  if (!Number.isInteger(read) || read < 1) throw new InvalidArgumentError('Give a whole number of days.');
  return read;
};

const program = new Command()
  .name('rotate-token')
  .description('Rotate REBASED_SERVICE_ACCOUNT_TOKEN and print the new one to this terminal, once')
  .option('-d, --days <days>', 'How many days from today the new token answers for', days, DAYS)
  .parse();

await rotateToken(program.opts<{ days: number }>().days, theTerminal).catch(fail);

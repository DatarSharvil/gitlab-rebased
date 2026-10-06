import { Command } from 'commander';
import { parseYear } from '~/cli/command_line';
import { serviceAccountIn } from '../serving/serviceAccount';
import { fail, opening } from './failing';
import { gatherAsAsked } from './gathering';

const program = new Command()
  .name('gather-report')
  .description('Gather a subject’s public work as the service account, into the store the service answers out of')
  .requiredOption('-u, --username <username>', 'The subject to gather a year of')
  .option('-y, --year <year>', 'Four-digit year to gather', (value) => parseYear(value), new Date().getFullYear())
  .option('--database <url>', 'The store to gather into, where REBASED_DATABASE_URL is not it')
  .parse();

const { database, ...asked } = program.opts<{ username: string; year: number; database?: string }>();
const { run } = await gatherAsAsked(asked, await serviceAccountIn(), () => opening(database)).catch(fail);

if (run.failure !== undefined) process.exitCode = 1;

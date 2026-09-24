import { Command } from 'commander';
import { httpTransport } from '~/cli/client';
import { parseYear } from '~/cli/command_line';
import { endTracing, startTracing } from '../tracing/exporting';
import { fail, opening } from './failing';
import { type Asked, gatherAsAsked } from './gathering';

const program = new Command()
  .name('gather-report')
  .description('Gather a report here and store it where the service answers out of, no browser doing the work')
  .requiredOption('-u, --username <username>', 'The subject to gather a year of')
  .requiredOption('-i, --instanceUrl <instance>', 'The instance to read it from')
  .option('-y, --year <year>', 'Four-digit year to gather', (value) => parseYear(value), new Date().getFullYear())
  .option('-t, --token <token>', 'A token for that instance', process.env.GITLAB_TOKEN)
  .option('--publicOnly', 'Read the subject’s public work alone, with a token that need not be theirs', false)
  .option('--database <url>', 'The store to gather into, where REBASED_DATABASE_URL is not it')
  .parse();

const { database, ...asked } = program.opts<Asked & { database?: string }>();

startTracing();
const { run } = await gatherAsAsked(asked, () => opening(database), httpTransport).catch(async (why: unknown) => {
  await endTracing();
  return fail(why);
});

await endTracing();

if (run.failure !== undefined) process.exitCode = 1;

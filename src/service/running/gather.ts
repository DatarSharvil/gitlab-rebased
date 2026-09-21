import { Command } from 'commander';
import { httpTransport } from '~/cli/client';
import { parseYear } from '~/cli/command_line';
import type { ETLConfig } from '~/cli/config';
import { describeRun } from '~/cli/gather';
import { errorChain, logger } from '~/cli/run/logger';
import { EVERY_SET } from '../gather/gathering';
import { openStore, type Store } from '../serving/store';
import { gatherOnServer } from './gathering';

const fail: (why: unknown) => never = (why) => {
  for (const line of errorChain(why)) logger.error(line);
  process.exit(1);
};

/** Named no connection, a store says so before it is opened, and that reads like the rest of these. */
const opening = (url: string | undefined): Store => {
  try {
    return openStore(url);
  } catch (why) {
    return fail(why);
  }
};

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

const options = program.opts<{
  username: string;
  instanceUrl: string;
  year: number;
  token?: string;
  publicOnly: boolean;
  database?: string;
}>();

const token = options.token || fail('No token to read the instance with: set GITLAB_TOKEN or pass --token.');

/** Everything the run is told, which is everything but the token: it stops at the transport. */
const of: Omit<ETLConfig, 'token'> = {
  username: options.username,
  instanceUrl: options.instanceUrl,
  year: options.year,
  publicOnly: options.publicOnly,
};

const store = opening(options.database);
const { run, cost } = await gatherOnServer(of, httpTransport(token, of.instanceUrl), store)
  .finally(() => store.close())
  .catch(fail);

if (cost === undefined) {
  fail(`Stopped after ${run.sets} of ${EVERY_SET} record sets. Run ${run.id} in the store says why.`);
}

logger.success(`Stored the report for @${run.username} ${run.year}`);
for (const line of describeRun(cost)) logger.info(line);

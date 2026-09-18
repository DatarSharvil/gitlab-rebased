import { Command } from 'commander';
import { httpTransport } from '~/cli/client';
import { parseYear } from '~/cli/command_line';
import type { ETLConfig } from '~/cli/config';
import { describeRun } from '~/cli/gather';
import { errorChain, logger } from '~/cli/logger';
import { EVERY_SET } from '../gather/gathering';
import { databasePath, openStore } from '../serving/store';
import { gatherOnServer } from './gathering';

/**
 * One way out, so every failure here reads alike rather than some of them as a stack trace.
 * Annotated rather than inferred, which is what lets the compiler read a call to it as the end of
 * the program.
 */
const fail: (why: unknown) => never = (why) => {
  for (const line of errorChain(why)) logger.error(line);
  process.exit(1);
};

const program = new Command()
  .name('gather-report')
  .description('Gather a report here and store it where the service answers out of, no browser doing the work')
  .requiredOption('-u, --username <username>', 'The subject to gather a year of')
  .requiredOption('-i, --instanceUrl <instance>', 'The instance to read it from')
  .option('-y, --year <year>', 'Four-digit year to gather', (value) => parseYear(value), new Date().getFullYear())
  .option('-t, --token <token>', 'A token for that instance', process.env.GITLAB_TOKEN)
  .option('--publicOnly', 'Read the subject’s public work alone, with a token that need not be theirs', false)
  .option('--database <path>', 'The store to gather into', databasePath())
  .parse();

const options = program.opts<{
  username: string;
  instanceUrl: string;
  year: number;
  token?: string;
  publicOnly: boolean;
  database: string;
}>();

// `||` rather than `??`: a `GITLAB_TOKEN` set to nothing is a token nobody set, and `??` would
// hand it to the transport as a credential and fail four requests later.
const token = options.token || fail('No token to read the instance with: set GITLAB_TOKEN or pass --token.');

/** Everything the run is told, which is everything but the token: it stops at the transport. */
const of: Omit<ETLConfig, 'token'> = {
  username: options.username,
  instanceUrl: options.instanceUrl,
  year: options.year,
  publicOnly: options.publicOnly,
};

const store = openStore(options.database);
// Closed whichever way the run went, the file and the journal beside it being one store until it
// is. A write the store refuses is the one failure a run cannot record on itself, so it is
// reported here rather than thrown.
const { run, cost } = await gatherOnServer(of, httpTransport(token, of.instanceUrl), store)
  .finally(() => store.close())
  .catch(fail);

// No cost is what a run that stopped answers with. Why it stopped is on the run rather than in this
// line: a failure names what the run was reading, and an operator's log is nobody's who it is about.
if (cost === undefined) {
  fail(`Stopped after ${run.sets} of ${EVERY_SET} record sets. Run ${run.id} in ${options.database} says why.`);
}

logger.success(`Stored the report for @${run.username} ${run.year} in ${options.database}`);
for (const line of describeRun(cost)) logger.info(line);

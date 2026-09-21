import { Command, InvalidArgumentError } from 'commander';
import { DOT_ENV, type RecordedRun, readFromDotEnv } from '~/cli/dot_env';
import { fromDirectory, PUBLISHED_DATA_DIR, readPublishedData } from '~/cli/published_data';
import { errorChain, logger } from '~/cli/run/logger';
import { openStore, type Store, TOKEN_OWNERS, type TokenOwner } from '../serving/store';

/** One way out, so every failure here reads alike rather than some of them as a stack trace. */
const fail = (error: unknown): never => {
  for (const line of errorChain(error)) logger.error(line);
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

/** A spelling nothing recognises reads as unsaid, and is reported beside whatever else is. */
const ownerIn = (raw: string | undefined): TokenOwner | undefined =>
  TOKEN_OWNERS.find((owner) => owner === raw?.trim());

/** Likewise a time nothing can read: the store orders reports by this, and cannot order that. */
const instantIn = (raw: string | undefined): string | undefined => {
  const at = new Date(raw ?? '');

  return Number.isNaN(at.getTime()) ? undefined : at.toISOString();
};

const given = <T>(read: (raw: string) => T | undefined, expected: string) => {
  return (raw: string): T => {
    const found = read(raw);

    if (found === undefined) throw new InvalidArgumentError(expected);
    return found;
  };
};

const program = new Command()
  .name('load-report')
  .description('Load a report the CLI wrote into the store the service answers out of')
  .option('-d, --directory <path>', 'The published files to load', PUBLISHED_DATA_DIR)
  .option('-e, --env <path>', 'The file the run recorded itself in, beside them', DOT_ENV)
  .option('--database <url>', 'The store to load them into, where REBASED_DATABASE_URL is not it')
  .option('-y, --year <year>', 'The year the report is of, where that file does not say')
  .option('-i, --instanceUrl <url>', 'The instance it was gathered from, where that file does not say')
  .option(
    '--gatheredAt <timestamp>',
    'When it was gathered, where that file does not say',
    given(instantIn, 'Give a timestamp, for example 2026-01-02T03:04:05Z.'),
  )
  .option(
    `--tokenOwner <${TOKEN_OWNERS.join('|')}>`,
    'Whose token gathered it, where that file does not say',
    given(ownerIn, `Give one of ${TOKEN_OWNERS.join(', ')}.`),
  )
  .parse();

const options = program.opts<{
  directory: string;
  env: string;
  database?: string;
  year?: string;
  instanceUrl?: string;
  gatheredAt?: string;
  tokenOwner?: TokenOwner;
}>();

const recorded: RecordedRun = await readFromDotEnv(options.env).catch((error: NodeJS.ErrnoException) =>
  error.code === 'ENOENT' ? {} : fail(error),
);

const stated = {
  year: options.year ?? recorded.year,
  instanceUrl: options.instanceUrl ?? recorded.instanceUrl,
  gatheredAt: options.gatheredAt ?? instantIn(recorded.gatheredAt),
  tokenOwner: options.tokenOwner ?? ownerIn(recorded.tokenOwner),
};

const missing = Object.entries(stated)
  .filter(([, value]) => !value)
  .map(([name]) => name);

if (missing.length > 0) {
  fail(`No ${missing.join(', ')} for this report: ${options.env} does not say it, and neither did the command line.`);
}

/** What an empty `missing` means, which the compiler cannot read off a list built at runtime. */
type Stated = { [Name in keyof typeof stated]: NonNullable<(typeof stated)[Name]> };

const { year, ...provenance } = stated as Stated;

const report = await readPublishedData(fromDirectory(options.directory)).catch(fail);
const { id, username } = report.user_info;
const store = opening(options.database);

await store
  .save({ subjectId: id, username, year, provenance, report })
  .finally(() => store.close())
  .catch(fail);

logger.success(`Stored the report for @${username} ${year}`);

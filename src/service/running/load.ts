import { Command, InvalidArgumentError } from 'commander';
import { DOT_ENV } from '~/cli/dot_env';
import { fromDirectory, PUBLISHED_DATA_DIR } from '~/cli/published_data';
import { logger } from '~/cli/run/logger';
import { TOKEN_OWNERS } from '../serving/store';
import { fail, opening } from './failing';
import { instantIn, loadReport, ownerIn, type Said } from './loading';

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

const { directory, database, ...said } = program.opts<Said & { directory: string; database?: string }>();
const stored = await loadReport(said, fromDirectory(directory), () => opening(database)).catch(fail);

logger.success(`Stored the report for @${stored.username} ${stored.year}`);

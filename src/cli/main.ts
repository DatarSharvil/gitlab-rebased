import chalk from 'chalk';
import { Command } from 'commander';
import figlet from 'figlet';
import { pastel } from 'gradient-string';
import { GitLabApiClient } from './client';
import { type ETLConfig, parseYear, saveToDotEnv } from './config';
import { GitLabETL } from './etl';
import { errorChain, logger } from './logger';
import { PUBLISHED_DATA_DIR } from './published_data';
import { verifyToken } from './token';

const program = new Command();

console.log(
  pastel.multiline(
    figlet.textSync('GitLab Rebased', {
      font: 'Standard',
      horizontalLayout: 'full',
    }),
  ),
);
logger.pastel('Your year at GitLab, rebased ✨\n');

const programOptions = {
  USER_NAME: 'username',
  INSTANCE: 'instanceUrl',
  YEAR: 'year',
  TOKEN: 'token',
} as const satisfies Record<string, keyof Omit<ETLConfig, 'outputPath'>>;

/**
 * What the flags supply, named by the table rather than taken whole from `ETLConfig`: a field the
 * table leaves out is then missing from the assembly below, where `ETLConfig` requires it, rather
 * than `undefined` in a config that typechecks.
 *
 * `outputPath` is the field with no flag: the site reads one directory and cannot be pointed at
 * another, so a run told to write elsewhere succeeds and the build then fails.
 */
type CommandLineOptions = Pick<ETLConfig, (typeof programOptions)[keyof typeof programOptions]>;

program
  .name('gitlab-rebased')
  .description('CLI to fetch GitLab Statistics')
  .version('0.0.1')
  .requiredOption(`-u, --${programOptions.USER_NAME} <username>`, 'GitLab username to fetch stats for')
  .option(`-i, --${programOptions.INSTANCE} <instance>`, 'GitLab instance to fetch stats for', 'https://gitlab.com')
  .option(
    `-y, --${programOptions.YEAR} <year>`,
    'Four-digit year to fetch stats for',
    (value) => parseYear(value, 'GITLAB_YEAR'),
    new Date().getFullYear(),
  )
  .option(`-t, --${programOptions.TOKEN} <token>`, 'GitLab API token', process.env.GITLAB_TOKEN);

program.parse();

const options: ETLConfig = { ...program.opts<CommandLineOptions>(), outputPath: PUBLISHED_DATA_DIR };

if (!options.token) {
  console.error('Error: GitLab API token is required. Set GITLAB_TOKEN environment variable or use --token option.');
  process.exit(1);
}

logger.info(
  `Fetching stats for ${chalk.green(options.username)} on ${chalk.green(
    options.instanceUrl,
  )} for ${chalk.green(options.year)}`,
);

logger.info(`Output is saved to ${chalk.green(options.outputPath)}`);

logger.info(`Using token starting with ${chalk.green(options.token.slice(0, 5))}...`);

const client = new GitLabApiClient(options.token, options.instanceUrl, logger);

try {
  await verifyToken(client, options.instanceUrl, options.username, logger);
} catch (error) {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

const etl = new GitLabETL(client, logger, options);

// This allows Astro to read the .env file for build time variables
await saveToDotEnv(options, logger);

try {
  await etl.run();
} catch (error) {
  for (const line of errorChain(error)) {
    logger.error(line);
  }
  process.exit(1);
}

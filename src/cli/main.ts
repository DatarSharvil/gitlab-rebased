import chalk from 'chalk';
import { Command } from 'commander';
import figlet from 'figlet';
import { pastel } from 'gradient-string';
import { asyncLocalScope } from './async_scope';
import { GitLabApiClient, httpTransport } from './client';
import { parseYear } from './command_line';
import { type ETLConfig, PUBLIC_ONLY_OPTION } from './config';
import { saveToDotEnv } from './dot_env';
import { gather } from './gather';
import { PUBLISHED_DATA_DIR } from './published_data';
import { errorChain, logger } from './run/logger';
import { toDirectory } from './run/sink';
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
  PUBLIC_ONLY: PUBLIC_ONLY_OPTION,
} as const satisfies Record<string, keyof ETLConfig>;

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
  .option(`-t, --${programOptions.TOKEN} <token>`, 'GitLab API token', process.env.GITLAB_TOKEN)
  .option(
    `--${programOptions.PUBLIC_ONLY}`,
    "Report on the username's public work alone, with a token that need not belong to it",
    false,
  );

program.parse();

const options: ETLConfig = program.opts<CommandLineOptions>();

if (!options.token) {
  console.error('Error: GitLab API token is required. Set GITLAB_TOKEN environment variable or use --token option.');
  process.exit(1);
}

logger.info(
  `Fetching stats for ${chalk.green(options.username)} on ${chalk.green(
    options.instanceUrl,
  )} for ${chalk.green(options.year)}`,
);

logger.info(`Output is saved to ${chalk.green(PUBLISHED_DATA_DIR)}`);

logger.info(`Using token starting with ${chalk.green(options.token.slice(0, 5))}...`);

// One transport for the check and the run: the core builds none of its own, and the token stops here.
const transport = httpTransport(options.token, options.instanceUrl);

try {
  await verifyToken(new GitLabApiClient(options.token, options.instanceUrl, logger, transport), options, logger);
} catch (error) {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

// This allows Astro to read the .env file for build time variables
await saveToDotEnv(options, logger);

try {
  await gather({
    transport,
    config: options,
    // No flag chooses the directory: the site reads one, so a run told to write elsewhere fails the build.
    sink: toDirectory(PUBLISHED_DATA_DIR),
    logger,
    scope: asyncLocalScope(),
  });
} catch (error) {
  for (const line of errorChain(error)) {
    logger.error(line);
  }
  process.exit(1);
}

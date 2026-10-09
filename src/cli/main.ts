import chalk from 'chalk';
import { Command } from 'commander';
import figlet from 'figlet';
import { pastel } from 'gradient-string';
import { asyncLocalScope } from './async_scope';
import { GitLabApiClient, httpTransport } from './client';
import { parseYear } from './command_line';
import { type ETLConfig, INCLUDE_PRIVATE_OPTION } from './config';
import { saveToDotEnv } from './dot_env';
import { gather } from './gather';
import { PUBLISHED_DATA_DIR } from './published_data';
import { aPauseSaying } from './rate_limit';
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
} as const satisfies Record<string, keyof ETLConfig | 'token'>;

type CommandLineOptions = Pick<ETLConfig, Exclude<(typeof programOptions)[keyof typeof programOptions], 'token'>> & {
  readonly token: string;
  readonly [INCLUDE_PRIVATE_OPTION]: boolean;
};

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
    `--${INCLUDE_PRIVATE_OPTION}`,
    "Add the username's private work, as counts, with a token that must belong to it",
    false,
  );

program.parse();

const { [INCLUDE_PRIVATE_OPTION]: includePrivate, token, ...given } = program.opts<CommandLineOptions>();
const options: ETLConfig = { ...given, publicOnly: !includePrivate };

if (!token) {
  console.error('Error: GitLab API token is required. Set GITLAB_TOKEN environment variable or use --token option.');
  process.exit(1);
}

logger.info(
  `Fetching stats for ${chalk.green(options.username)} on ${chalk.green(
    options.instanceUrl,
  )} for ${chalk.green(options.year)}`,
);

logger.info(`Output is saved to ${chalk.green(PUBLISHED_DATA_DIR)}`);

logger.info(`Using token starting with ${chalk.green(token.slice(0, 5))}...`);

const transport = httpTransport(token, options.instanceUrl);

const pause = aPauseSaying(logger);

try {
  const client = new GitLabApiClient(logger, pause.through(transport));

  await verifyToken(client, options, logger);
} catch (error) {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

await saveToDotEnv(options, logger);

try {
  await gather({
    transport,
    pause,
    config: options,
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

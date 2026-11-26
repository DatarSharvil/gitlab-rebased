import path from 'node:path';
import { Command } from 'commander';
import { type Capability, EVERY_CAPABILITY, INSTANCE_CAPABILITIES } from '~/shared/capabilities';
import { parseYear } from '../command_line';
import { INCLUDE_PRIVATE_OPTION } from '../config';
import { saveToDotEnv } from '../dot_env';
import { PUBLISHED_DATA_DIR } from '../published_data';
import { logger } from '../run/logger';
import { toDirectory } from '../run/sink';
import { DEMO_SEED, DEMO_USERNAME, gatheredCorpus } from './gathered';
import { markFixtures, whyNotOverwrite } from './overwrite';

const program = new Command()
  .name('generate-fixtures')
  .description('Gather a fixture dataset from the GitLab double so the site can typecheck and build without a token')
  .option('-u, --username <username>', 'Username the fixture user is generated for', DEMO_USERNAME)
  .option('-i, --instanceUrl <instance>', 'GitLab instance the fixture URLs point at', 'https://gitlab.com')
  .option(
    '-y, --year <year>',
    'Four-digit year the fixture activity falls in',
    (value) => parseYear(value),
    new Date().getFullYear(),
  )
  .option('-s, --seed <seed>', 'Seed for the generator, so a given seed always produces the same data', `${DEMO_SEED}`)
  .option(
    '-w, --without <capabilities>',
    `Capabilities the fixture instance cannot answer for, comma separated (${INSTANCE_CAPABILITIES.join(', ')}); diffStats or assignedEpics turns off both and achievements, as a fine-grained token does`,
    '',
  )
  .option(`--${INCLUDE_PRIVATE_OPTION}`, 'Add private work, as `pnpm cli:run --includePrivate` does', false)
  .option('-f, --force', 'Overwrite a report and .env that fixtures:generate did not write', false)
  .parse();

const options = program.opts<{
  username: string;
  instanceUrl: string;
  year: number;
  seed: string;
  without: string;
  includePrivate: boolean;
  force: boolean;
}>();

const refusal = options.force ? undefined : await whyNotOverwrite(process.cwd());
if (refusal !== undefined) {
  logger.error(refusal);
  process.exit(1);
}

const numeric = (flag: string, raw: string): number => {
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    logger.error(`--${flag} must be a number, got "${raw}"`);
    process.exit(1);
  }
  return value;
};

const capabilitiesWithout = (raw: string) => {
  const names = raw
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);

  const unknown = names.filter((name) => !INSTANCE_CAPABILITIES.includes(name as Capability));
  if (unknown.length > 0) {
    logger.error(`--without does not know ${unknown.join(', ')}; expected any of ${INSTANCE_CAPABILITIES.join(', ')}`);
    process.exit(1);
  }

  return {
    ...EVERY_CAPABILITY,
    ...Object.fromEntries(names.map((name) => [name, false])),
    privateWork: options.includePrivate,
  };
};

const year = options.year;
const corpus = await gatheredCorpus({
  year,
  username: options.username,
  instanceUrl: options.instanceUrl,
  seed: numeric('seed', options.seed),
  capabilities: capabilitiesWithout(options.without),
});

const outputPath = path.resolve(PUBLISHED_DATA_DIR);
const sink = toDirectory(outputPath);
for (const [name, data] of Object.entries(corpus)) await sink.write(name, data);

logger.success(`Wrote ${Object.keys(corpus).length} fixture files to ${outputPath} for ${options.username} ${year}`);

await saveToDotEnv({ instanceUrl: options.instanceUrl, year }, logger);
await markFixtures(process.cwd());

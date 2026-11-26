import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Command } from 'commander';
import type { z } from 'zod';
import { type Capability, EVERY_CAPABILITY, INSTANCE_CAPABILITIES } from '~/shared/capabilities';
import { parseYear } from '../command_line';
import { INCLUDE_PRIVATE_OPTION } from '../config';
import { saveToDotEnv } from '../dot_env';
import { PUBLISHED_DATA_DIR } from '../published_data';
import { PUBLISHED_SCHEMAS } from '../published_files';
import { logger } from '../run/logger';
import { buildFixtures, type FixtureBundle } from './builders';
import { markFixtures, whyNotOverwrite } from './overwrite';
import { buildWorld, DEMO_SEED, DEMO_USERNAME } from './world';

const SCHEMAS: { [Name in keyof FixtureBundle]: z.ZodType<FixtureBundle[Name]> } = PUBLISHED_SCHEMAS;

const program = new Command()
  .name('generate-fixtures')
  .description('Generate a schema-validated fixture dataset so the site can typecheck and build without a token')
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
    `Capabilities the fixture instance cannot answer for, comma separated (${INSTANCE_CAPABILITIES.join(', ')})`,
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
const seed = numeric('seed', options.seed);
const capabilities = capabilitiesWithout(options.without);

const world = buildWorld({
  year,
  username: options.username,
  instanceUrl: options.instanceUrl,
  capabilities,
  seed,
});
const fixtures = await buildFixtures(world);

const REPORTED_ISSUES = 5;

const validated = Object.entries(fixtures).map(([name, data]) => {
  const result = SCHEMAS[name as keyof FixtureBundle].safeParse(data);
  if (!result.success) {
    const { issues } = result.error;
    logger.error(
      `${name}.json does not match its production schema — the generator is out of date (${issues.length}):`,
    );
    for (const issue of issues.slice(0, REPORTED_ISSUES)) {
      logger.error(`  ${issue.path.join('.') || '<root>'}: ${issue.message}`);
    }
    if (issues.length > REPORTED_ISSUES) {
      logger.error(`  ...and ${issues.length - REPORTED_ISSUES} more`);
    }
    process.exit(1);
  }
  return [name, result.data] as const;
});

const outputPath = path.resolve(PUBLISHED_DATA_DIR);
await mkdir(outputPath, { recursive: true });
for (const [name, data] of validated) {
  await writeFile(path.join(outputPath, `${name}.json`), JSON.stringify(data, null, 2));
}

logger.success(`Wrote ${validated.length} fixture files to ${outputPath} for ${world.username} ${year}`);

await saveToDotEnv({ instanceUrl: options.instanceUrl, year }, logger);
await markFixtures(process.cwd());

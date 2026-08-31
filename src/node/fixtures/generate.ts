import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Command } from 'commander';
import type { z } from 'zod';
import {
  CAPABILITY_NAMES,
  type Capability,
  EVERY_CAPABILITY,
  instanceCapabilitiesSchema,
} from '../../shared/capabilities';
import { parseYear, saveToDotEnv } from '../config';
import { epicsSchema } from '../epics/epics_etl';
import { issuesSchema } from '../issues/issue_etl';
import { logger } from '../logger';
import { mergeRequestsSchema } from '../merge_request/merge_request_etl';
import { gitLabNetworkSchema } from '../network_graph/network_graph_etl';
import { userDetailsOutputSchema } from '../user_info/user_details_etl';
import { userInfoSchema } from '../user_info/user_etl';
import { buildFixtures, type FixtureBundle } from './builders';
import { buildWorld } from './world';

const DEFAULT_SEED = 20261201;
const DEFAULT_USERNAME = 'rebased-demo';

const SCHEMAS: { [Name in keyof FixtureBundle]: z.ZodType<FixtureBundle[Name]> } = {
  instance_capabilities: instanceCapabilitiesSchema,
  user_info: userInfoSchema,
  epics: epicsSchema,
  issues: issuesSchema,
  assigned_merge_requests: mergeRequestsSchema,
  reviewed_merge_requests: mergeRequestsSchema,
  authored_merge_requests: mergeRequestsSchema,
  network_graph: gitLabNetworkSchema,
  user_details: userDetailsOutputSchema,
};

const program = new Command()
  .name('generate-fixtures')
  .description('Generate a schema-validated fixture dataset so the site can typecheck and build without a token')
  .option('-u, --username <username>', 'Username the fixture user is generated for', DEFAULT_USERNAME)
  .option('-i, --instanceUrl <instance>', 'GitLab instance the fixture URLs point at', 'https://gitlab.com')
  .option(
    '-y, --year <year>',
    'Four-digit year the fixture activity falls in',
    (value) => parseYear(value),
    new Date().getFullYear(),
  )
  .option('-o, --outputPath <path>', 'Directory the fixture JSON is written to', 'tmp')
  .option(
    '-s, --seed <seed>',
    'Seed for the generator, so a given seed always produces the same data',
    `${DEFAULT_SEED}`,
  )
  .option(
    '-w, --without <capabilities>',
    `Capabilities the fixture instance cannot answer for, comma separated (${CAPABILITY_NAMES.join(', ')})`,
    '',
  )
  .parse();

const options = program.opts<{
  username: string;
  instanceUrl: string;
  year: number;
  outputPath: string;
  seed: string;
  without: string;
}>();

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

  const unknown = names.filter((name) => !CAPABILITY_NAMES.includes(name as Capability));
  if (unknown.length > 0) {
    logger.error(`--without does not know ${unknown.join(', ')}; expected any of ${CAPABILITY_NAMES.join(', ')}`);
    process.exit(1);
  }

  return { ...EVERY_CAPABILITY, ...Object.fromEntries(names.map((name) => [name, false])) };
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
const fixtures = buildFixtures(world);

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

const outputPath = path.resolve(options.outputPath);
await mkdir(outputPath, { recursive: true });
for (const [name, data] of validated) {
  await writeFile(path.join(outputPath, `${name}.json`), JSON.stringify(data, null, 2));
}

logger.success(`Wrote ${validated.length} fixture files to ${outputPath} for ${world.username} ${year}`);

// The site filters every chart by PUBLIC_GITLAB_YEAR, so a .env that disagrees with the
// fixtures builds a green, entirely empty page.
await saveToDotEnv(
  {
    token: '',
    instanceUrl: options.instanceUrl,
    username: options.username,
    year,
    outputPath: options.outputPath,
    projectPath: `${options.username}/gitlab-rebased`,
  },
  logger,
);

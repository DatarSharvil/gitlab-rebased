import { faker } from '@faker-js/faker';
import type { RunCapabilities } from '~/shared/capabilities';

export type FixtureGroup = {
  gid: string;
  numericId: number;
  fullPath: string;
};

export type FixtureProject = {
  gid: string;
  numericId: number;
  name: string;
  fullPath: string;
  group: FixtureGroup;
};

export type FixtureWorld = {
  year: number;
  username: string;
  instanceUrl: string;
  capabilities: RunCapabilities;
  collaborators: string[];
  projects: FixtureProject[];
};

export type WorldOptions = {
  year: number;
  username: string;
  instanceUrl: string;
  capabilities: RunCapabilities;
  seed: number;
};

const GROUP_PATHS = ['acme-platform', 'acme-frontend', 'acme-infra', 'open-tooling'];

const PROJECT_NAMES = [
  'api-gateway',
  'web-client',
  'design-system',
  'runner-images',
  'docs-site',
  'auth-service',
  'metrics-collector',
  'rebased-cli',
];

// The dotted one is a versioned directory, whose dot is not the file's extension.
const SOURCE_DIRECTORIES = [
  'src/components',
  'src/components/graphs',
  'src/cli',
  'src/cli/merge_request',
  'src/utils',
  'src/pages',
  'doc',
  'spec/features',
  'spec/fixtures/api.v2',
  '.gitlab/ci',
];

// The empty one is a `Gemfile`, and it is the bucket the charts attribute lines to least like the
// rest. The shouted one buckets with `.ts`, because case is not a language.
const FILE_EXTENSIONS = ['.ts', '.vue', '.astro', '.rb', '.md', '.yml', '.css', '.json', '.TS', ''];

// Uppercase because a pipeline's status arrives on the GraphQL connection as `PipelineStatusEnum`.
const PIPELINE_STATUSES = ['SUCCESS', 'FAILED', 'CANCELED', 'SKIPPED'];

const LABELS = ['backend', 'frontend', 'bug', 'feature', 'documentation', 'security', 'tech debt', 'ux'];

const MILESTONES = ['17.6', '17.7', '17.8', '17.9', '18.0'];

const COLLABORATOR_COUNT = 24;

export const buildWorld = ({ year, username, instanceUrl, capabilities, seed }: WorldOptions): FixtureWorld => {
  faker.seed(seed);

  const groups: FixtureGroup[] = GROUP_PATHS.map((fullPath, index) => ({
    gid: `gid://gitlab/Group/${100 + index}`,
    numericId: 100 + index,
    fullPath,
  }));

  const projects: FixtureProject[] = PROJECT_NAMES.map((name, index) => {
    const group = groups[index % groups.length];
    return {
      gid: `gid://gitlab/Project/${1000 + index}`,
      numericId: 1000 + index,
      name,
      fullPath: `${group.fullPath}/${name}`,
      group,
    };
  });

  // uniqueArray guarantees the raw values differ; normalising can still collapse two of
  // them onto one username, so the set is what makes the count mean anything.
  const collaborators = new Set<string>();
  while (collaborators.size < COLLABORATOR_COUNT) {
    const candidate = faker.internet
      .username()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    if (candidate !== username) {
      collaborators.add(candidate);
    }
  }

  return { year, username, instanceUrl, capabilities, collaborators: [...collaborators], projects };
};

export const pickProject = (world: FixtureWorld): FixtureProject => faker.helpers.arrayElement(world.projects);

export const pickCollaborators = (world: FixtureWorld, max: number): string[] =>
  faker.helpers.arrayElements(world.collaborators, { min: 0, max });

export const pickLabels = (): string[] => faker.helpers.arrayElements(LABELS, { min: 0, max: 3 });

export const pickMilestone = (): string | null =>
  faker.datatype.boolean({ probability: 0.6 }) ? faker.helpers.arrayElement(MILESTONES) : null;

export const pickPipelineStatus = (): string =>
  faker.helpers.weightedArrayElement(
    PIPELINE_STATUSES.map((status, index) => ({ value: status, weight: 8 - index * 2 })),
  );

export const filePath = (): string =>
  `${faker.helpers.arrayElement(SOURCE_DIRECTORIES)}/${faker.hacker.noun().replace(/\s+/g, '_')}${faker.helpers.arrayElement(FILE_EXTENSIONS)}`;

export const title = (): string => faker.git.commitMessage();

const isWeekend = (date: Date): boolean => date.getUTCDay() === 0 || date.getUTCDay() === 6;

/**
 * Weekday-and-office-hours weighted so the heatmap, streak and time-of-day charts
 * render the structure they were built to show rather than uniform noise.
 */
export const activityTimestamp = (year: number): string => {
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1) - 1;
  let date = new Date(faker.number.int({ min: start, max: end }));
  if (isWeekend(date) && faker.datatype.boolean({ probability: 0.85 })) {
    date = new Date(faker.number.int({ min: start, max: end }));
  }
  date.setUTCHours(faker.number.int({ min: 7, max: 20 }), faker.number.int({ min: 0, max: 59 }), 0, 0);
  return date.toISOString();
};

export const laterTimestamp = (from: string, maxHours: number): string =>
  new Date(new Date(from).getTime() + faker.number.int({ min: 20, max: maxHours * 60 }) * 60_000).toISOString();

export const earlierTimestamp = (from: string, maxHours: number): string =>
  new Date(new Date(from).getTime() - faker.number.int({ min: 20, max: maxHours * 60 }) * 60_000).toISOString();

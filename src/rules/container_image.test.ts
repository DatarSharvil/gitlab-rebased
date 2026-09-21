import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from './tree';

const IMAGE = 'Dockerfile';
const CONTEXT = '.dockerignore';
const PIPELINE = '.gitlab-ci.yml';
const COMPOSE = 'compose.yaml';

const file = (name: string): string => readFileSync(join(ROOT, name), 'utf8');

const manifest = (): { scripts: Record<string, string>; packageManager: string } => JSON.parse(file('package.json'));

/** A line the image fixes a name's value on, whether at build time or for whatever it starts. */
const NAMES_A_VALUE = /^(?:ENV|ARG)[ \t]+(.+)$/gm;
/** What the image runs given no other argument, which is the whole of how a colleague starts it. */
const RUNS = /^CMD[ \t]+(\[.*\])$/m;
/** Nothing in the image outlives it: the store is a connection to a database somewhere else. */
const KEPT = /^VOLUME\b/m;

const nameOf = (assignment: string): string => assignment.split('=')[0];

/** Upper snake case, because the other half of an assignment is a path or a digit and never that. */
const defaulted = (): string[] =>
  [...file(IMAGE).matchAll(NAMES_A_VALUE)]
    .flatMap(([, rest]) => rest.split(/\s+/).map(nameOf))
    .filter((name) => /^[A-Z][A-Z\d_]*$/.test(name));

const firstMatch = (pattern: RegExp, text: string, what: string): string => {
  const found = pattern.exec(text)?.[1];

  if (!found) throw new Error(`${what} is not in the ${IMAGE}`);
  return found;
};

/** A key of the object `saveToDotEnv` writes: the whole of what a run records about itself. */
const RECORDED = /^\s+([A-Z][A-Z\d_]*):/gm;

const recordedByARun = (): string[] => [...file('src/cli/dot_env.ts').matchAll(RECORDED)].map(([, name]) => name);

/** The tag of an image built on or run in, which is a `FROM` here and the default `image:` there.
 * Anchored on the keyword because `chown node:node` is not one. */
const NODE = /^(?:FROM|\s+image:)[ \t]+node:(\S+)/gm;
/** pnpm fetches what the manifest names the moment it finds it is not that, and an image that has
 * to reach the network before it can run anything is one that does not run offline. */
const PNPM = /\bnpm i -g (pnpm@\S+)/g;
/** The store, wherever one is started: twice in the pipeline and once in compose. A digit after
 * the colon and no `@` before it, so neither `postgres://` nor a host called postgres is one. */
const POSTGRES = /(?<![@:\w])postgres:(\d[\w.-]*)(?=$|[\s'"])/gm;

const every = (pattern: RegExp, text: string): string[] => [...text.matchAll(pattern)].map(([, found]) => found);

/** One spelling, however many times it is written: a stage left behind is the drift this is about. */
const theOne = (found: string[], what: string): string => {
  if (new Set(found).size !== 1) throw new Error(`the ${IMAGE} names ${found.length} ${what}: ${found.join(', ')}`);
  return found[0];
};

describe('the container image', () => {
  it('names no variable a run is described by, so the same image serves whoever a request names', () => {
    const named = [...recordedByARun(), 'GITLAB_TOKEN'].filter((name) => file(IMAGE).includes(name));

    expect(
      named,
      'the fork build inlines one subject\u2019s username and year into the HTML, so an image carrying a run is one colleague\u2019s page served to the next. The image carries the service, which renders per request.', // prettier-ignore
    ).toEqual([]);
  });

  it('decides only where it listens and that it phones nothing home, the store being elsewhere', () => {
    expect(defaulted().sort()).toEqual(['ASTRO_TELEMETRY_DISABLED', 'HOST']);
  });

  it('takes none of what the repository keeps out of git, the CLI having written a token owner into one', () => {
    const excluded = file(CONTEXT)
      .split('\n')
      .map((line) => line.trim());

    expect(excluded).toEqual(expect.arrayContaining(['.env', 'node_modules/', 'tmp/', 'public/']));
  });

  it('is one Postgres wherever one is started, the store being the same engine in each', () => {
    const named = [PIPELINE, COMPOSE].flatMap((name) => every(POSTGRES, file(name)));

    expect(
      theOne(named, 'Postgres images'),
      'a checkout, the pipeline and the container smoke-check each start their own store: on different majors they are different engines, and the one a test passed against is not the one anything else ran.', // prettier-ignore
    ).toBe('18-alpine');
  });

  it('is the runtime the pipeline runs, down to the libc, and the pnpm the manifest names', () => {
    expect(theOne(every(NODE, file(IMAGE)), 'base images')).toBe(theOne(every(NODE, file(PIPELINE)), 'node images'));
    expect(theOne(every(PNPM, file(IMAGE)), 'pnpm versions')).toBe(manifest().packageManager);
  });

  it('starts what the manifest starts, so where that build lands is named once', () => {
    expect(JSON.parse(firstMatch(RUNS, file(IMAGE), 'a default command'))).toEqual(
      manifest().scripts['service:start'].split(' '),
    );
  });

  it('keeps nothing of its own, so a restart loses none of a store it never held', () => {
    expect(
      KEPT.test(file(IMAGE)),
      'the store is a Postgres connection the image is told about, so a volume here would keep an empty directory and read as somewhere the reports are.', // prettier-ignore
    ).toBe(false);
  });

  it('is built by the pipeline, by a client the version of the daemon it talks to', () => {
    const pipeline = file(PIPELINE);
    const [client, daemon] = [/^\s+image: (docker:\S+?)-cli$/m, /^\s+- (docker:\S+?)-dind$/m].map(
      (pattern) => pattern.exec(pipeline)?.[1],
    );

    expect(pipeline).toMatch(/^\s+- docker build /m);
    expect(client).toBe(daemon);
    expect(client).toBeDefined();
  });

  it.each([
    ['a variable for whatever starts', NAMES_A_VALUE, 'ENV REBASED_DATABASE_URL=postgres://db/rebased', ['REBASED_DATABASE_URL']], // prettier-ignore
    ['both of a pair on one line', NAMES_A_VALUE, 'ENV PORT=8080 HOST=0.0.0.0', ['PORT', 'HOST']],
    ['a build argument given no value', NAMES_A_VALUE, 'ARG GITLAB_TOKEN', ['GITLAB_TOKEN']],
    ['not a name in prose', NAMES_A_VALUE, '# ENV is where a run would leak in', []],
    ['a key a run is recorded under', RECORDED, '    PUBLIC_GITLAB_YEAR: config.year,', ['PUBLIC_GITLAB_YEAR']],
    ['not the property it is read back into', RECORDED, "  year: 'PUBLIC_GITLAB_YEAR',", []],
  ])('finds %s', (_case, pattern, line, expected) => {
    const found = [...line.matchAll(new RegExp(pattern.source, 'gm'))].flatMap(([, rest]) =>
      rest.split(/\s+/).map(nameOf),
    );

    expect(found.filter((name) => /^[A-Z][A-Z\d_]*$/.test(name))).toEqual(expected);
  });

  it('read every file it compared to say all that', () => {
    for (const name of [PIPELINE, COMPOSE]) expect(every(POSTGRES, file(name))).not.toEqual([]);
    expect(every(POSTGRES, 'postgres://rebased:rebased@postgres:5432/rebased')).toEqual([]);
    expect(every(POSTGRES, '    - postgres:18-alpine')).toEqual(['18-alpine']);
    expect(every(NODE, file(IMAGE))).toContain('24-alpine');
    expect(every(NODE, file(PIPELINE))).toContain('24-alpine');
    expect(every(PNPM, file(IMAGE))).toContain(manifest().packageManager);
    expect(recordedByARun()).toContain('GITLAB_TOKEN_OWNER');
    expect(file(CONTEXT)).toContain('.env');
  });
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from './tree';

// The fork build inlines the run's own username and year into the HTML, so an image with a site in
// it is one subject's configuration and the second colleague to pull it gets the first colleague's
// page. The image carries the service instead, which renders per request and reads no `.env` — and
// then the only thing keeping a run out of it is that nothing puts one there, which is what this
// rules on, along with the versions it would otherwise drift from the pipeline and the manifest on.

const IMAGE = 'Dockerfile';
const CONTEXT = '.dockerignore';
const PIPELINE = '.gitlab-ci.yml';

const file = (name: string): string => readFileSync(join(ROOT, name), 'utf8');

const manifest = (): { scripts: Record<string, string>; packageManager: string } => JSON.parse(file('package.json'));

/** A line the image fixes a name's value on, whether at build time or for whatever it starts. */
const NAMES_A_VALUE = /^(?:ENV|ARG)[ \t]+(.+)$/gm;
/** What the image runs given no other argument, which is the whole of how a colleague starts it. */
const RUNS = /^CMD[ \t]+(\[.*\])$/m;
/** The directory the built service and the source the tool runs from are copied to. */
const WORKDIR = /^WORKDIR[ \t]+(\S+)$/m;
/** The one path whose contents outlive the container. */
const KEPT = /^VOLUME[ \t]+(\S+)$/m;

const nameOf = (assignment: string): string => assignment.split('=')[0];

/** Upper snake case, because the other half of an assignment is a path or a digit and never that. */
const defaulted = (): string[] =>
  [...file(IMAGE).matchAll(NAMES_A_VALUE)]
    .flatMap(([, rest]) => rest.split(/\s+/).map(nameOf))
    .filter((name) => /^[A-Z][A-Z\d_]*$/.test(name));

const valueGiven = (name: string): string => {
  const found = [...file(IMAGE).matchAll(NAMES_A_VALUE)]
    .flatMap(([, rest]) => rest.split(/\s+/))
    .find((assignment) => nameOf(assignment) === name);

  if (!found?.includes('=')) throw new Error(`the ${IMAGE} gives ${name} no value`);
  return found.slice(found.indexOf('=') + 1);
};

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

const every = (pattern: RegExp, text: string): string[] => [...text.matchAll(pattern)].map(([, found]) => found);

/** One spelling, however many times it is written: a stage left behind is the drift this is about. */
const theOne = (found: string[], what: string): string => {
  if (new Set(found).size !== 1) throw new Error(`the ${IMAGE} names ${found.length} ${what}: ${found.join(', ')}`);
  return found[0];
};

describe('the container image', () => {
  // A token in a layer is a token published: `docker save` hands over every one of them, and a
  // `RUN` that consumed one leaves it in the layer that ran.
  it('names no variable a run is described by, so the same image serves whoever a request names', () => {
    const named = [...recordedByARun(), 'GITLAB_TOKEN'].filter((name) => file(IMAGE).includes(name));

    expect(named).toEqual([]);
  });

  // The rule above is a list of names, and the next variable to carry a run will not be on it.
  // This is the closed half: the image decides these two and everything else comes from a caller.
  it('decides only where it listens, where it keeps the store, and that it phones nothing home', () => {
    expect(defaulted().sort()).toEqual(['ASTRO_TELEMETRY_DISABLED', 'HOST', 'REBASED_DATABASE']);
  });

  // `COPY . .` takes the build context whole, and a developer building this locally has a `.env`
  // the CLI wrote beside the report it last gathered.
  it('takes none of what the repository keeps out of git, the CLI having written a token owner into one', () => {
    const excluded = file(CONTEXT)
      .split('\n')
      .map((line) => line.trim());

    expect(excluded).toEqual(expect.arrayContaining(['.env', 'node_modules/', 'tmp/', 'public/']));
  });

  // Native modules resolve a musl build or a glibc one, and the smoke job already pays for that
  // distinction once. An image on a runtime the pipeline never ran is a difference no job catches.
  it('is the runtime the pipeline runs, down to the libc, and the pnpm the manifest names', () => {
    expect(theOne(every(NODE, file(IMAGE)), 'base images')).toBe(theOne(every(NODE, file(PIPELINE)), 'node images'));
    expect(theOne(every(PNPM, file(IMAGE)), 'pnpm versions')).toBe(manifest().packageManager);
  });

  // The command line is reached through the same scripts a checkout is, so the written
  // instructions are the written instructions. Starting the service is the one that cannot be:
  // `pnpm` re-reads its own version before it runs anything, and a container has no reason to.
  it('starts what the manifest starts, so where that build lands is named once', () => {
    expect(JSON.parse(firstMatch(RUNS, file(IMAGE), 'a default command'))).toEqual(
      manifest().scripts['service:start'].split(' '),
    );
  });

  // The store's default is under `tmp/`, which is also where the service is built to. Kept there,
  // the volume an operator mounts to hold the database across a restart covers the server as well.
  it('keeps the store where a volume over it covers nothing the build wrote', () => {
    const kept = firstMatch(KEPT, file(IMAGE), 'a volume');
    const app = firstMatch(WORKDIR, file(IMAGE), 'a working directory');

    expect(valueGiven('REBASED_DATABASE').startsWith(`${kept}/`)).toBe(true);
    expect(kept.startsWith(`${app}/`)).toBe(false);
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

  // Every rule above is an absence or a comparison, and both are green against a file that was
  // never read or a pattern that matches nothing. These are the spellings the two files are in.
  it.each([
    ['a variable for whatever starts', NAMES_A_VALUE, 'ENV REBASED_DATABASE=/data/reports.db', ['REBASED_DATABASE']],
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
    expect(every(NODE, file(IMAGE))).toContain('24-alpine');
    expect(every(NODE, file(PIPELINE))).toContain('24-alpine');
    expect(every(PNPM, file(IMAGE))).toContain(manifest().packageManager);
    expect(recordedByARun()).toContain('GITLAB_TOKEN_OWNER');
    expect(file(CONTEXT)).toContain('.env');
  });
});

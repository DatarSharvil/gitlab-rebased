import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { filesImportedBy, ROOT, reachedFrom, type SourceFile, scripts, sourcesOf } from './tree';

const FORK = 'astro.config.ts';
const SERVICE = 'astro.config.service.ts';

/** The directory each config hands Astro, whose `pages/` is the whole of what that build routes. */
const FORK_SRC = 'src/web';
const SERVICE_SRC = 'src/service';

const config = (name: string): string => readFileSync(join(ROOT, name), 'utf8');

/** A build that answers a request rather than writing a file: the adapter is what makes one. */
const NAMES_AN_ADAPTER = /\badapter\s*:/;
const OUTPUT = /\boutput\s*:\s*'(\w+)'/;
// Named as a constant in one config and inline in the other, which is one field either way.
const SRC_DIR = /\bsrcDir\s*[:=]\s*'([^']+)'/;

/** A route Astro renders on demand rather than at build time. */
const ON_DEMAND = /\bexport\s+const\s+prerender\s*=\s*false/;

const reachesTheService = (file: Pick<SourceFile, 'name' | 'source'>): boolean =>
  filesImportedBy(file).some((name) => name.startsWith(`${SERVICE_SRC}/`));

const routesIn = (part: 'pages' | 'routes'): SourceFile[] =>
  sourcesOf(part).filter(({ name }) => name.endsWith('.astro'));

/** The step of the `pages` job, the only build a fork ever runs, that runs `pnpm <script>`. */
const pagesJobStep = (script: string): string => {
  const job = readFileSync(join(ROOT, '.gitlab-ci.yml'), 'utf8').split(/^pages:$/m)[1] ?? '';
  const step = job
    .split('\n')
    .map((line) => line.replace(/^\s*-\s*/, '').trim())
    .find((line) => new RegExp(`^pnpm ${script}\\b`).test(line));

  if (!step) throw new Error(`the pages job has no \`pnpm ${script}\` step`);
  return step;
};

const cliRunArguments = (env: Record<string, string>): string =>
  execFileSync('/bin/sh', ['-c', `pnpm() { echo "$@"; }; ${pagesJobStep('cli:run')}`], { env, encoding: 'utf8' });

describe('the build a fork runs', () => {
  it('writes files and nothing that answers a request, so GitLab Pages can serve all of it', () => {
    expect(OUTPUT.exec(config(FORK))?.[1]).toBe('static');
    expect(config(FORK)).not.toMatch(NAMES_AN_ADAPTER);
  });

  it('prerenders every route it has, there being no server in a fork to render one later', () => {
    const onDemand = routesIn('pages').filter(({ source }) => ON_DEMAND.test(source));

    expect(onDemand.map(({ name }) => name)).toEqual([]);
  });

  it('never sees the service’s routes, they being under a directory it does not route', () => {
    expect(SRC_DIR.exec(config(FORK))?.[1]).toBe(`./${FORK_SRC}`);
    expect(routesIn('routes').map(({ name }) => name)).not.toEqual([]);
  });

  it('is the one the pipeline builds, with no other config named', () => {
    expect(scripts()['astro:build']).toBe('astro build');
    expect(pagesJobStep('astro:build')).toBe('pnpm astro:build');
  });

  it('reports on public work alone unless GITLAB_PRIVATE_WORK is true', () => {
    expect(cliRunArguments({})).not.toContain('--includePrivate');
    expect(cliRunArguments({ GITLAB_PRIVATE_WORK: 'false' })).not.toContain('--includePrivate');
    expect(cliRunArguments({ GITLAB_PRIVATE_WORK: 'true' })).toContain('--includePrivate');
    expect(cliRunArguments({ GITLAB_PRIVATE_WORK: 'true' })).not.toContain('--publicOnly');
  });

  it('reaches nothing under the service, there being no server in a fork to answer for one', () => {
    const built = reachedFrom([FORK, ...sourcesOf('web').map(({ name }) => name)]);
    const reaching = built.filter((file) => !file.name.startsWith(`${SERVICE_SRC}/`) && reachesTheService(file));

    expect(built.length).toBeGreaterThan(100);
    expect(
      reaching.map(({ name }) => name),
      'GitLab Pages runs nothing, so one import into src/service/ puts the store and the database behind it in a build that can only be served as files.',
    ).toEqual([]);
  });

  it('is not the build the service runs, which needs both of the things it refuses', () => {
    expect(OUTPUT.exec(config(SERVICE))?.[1]).toBe('server');
    expect(config(SERVICE)).toMatch(NAMES_AN_ADAPTER);
    expect(SRC_DIR.exec(config(SERVICE))?.[1]).toBe(`./${SERVICE_SRC}`);
    expect(scripts()['service:build']).toContain(SERVICE);
  });

  it.each([
    ['an adapter', NAMES_AN_ADAPTER, "  adapter: node({ mode: 'standalone' }),", true],
    ['no adapter in a mention of one', NAMES_AN_ADAPTER, '// The fork build names no adapter.', false],
    ['a source directory named inline', SRC_DIR, "  srcDir: './src/service',", true],
    ['one bound to a constant first', SRC_DIR, "const srcDir = './src/web';", true],
    ['a route rendered on demand', ON_DEMAND, 'export const prerender = false;', true],
    ['one prerendered by saying so', ON_DEMAND, 'export const prerender = true;', false],
  ])('finds %s', (_case, pattern, line, expected) => {
    expect(pattern.test(line)).toBe(expected);
  });

  it.each([
    ['the service reached on the alias', 'src/web/a.ts', "import { theStore } from '~/service/serving/store';", true],
    ['not one reached for types alone, which the compiler erases', 'src/web/a.ts', "import type { Served } from '~/service/serving/reports';", false], // biome-ignore format: one case a line
  ])('finds %s', (_case, name, source, expected) => {
    expect(reachesTheService({ name, source })).toBe(expected);
  });
});

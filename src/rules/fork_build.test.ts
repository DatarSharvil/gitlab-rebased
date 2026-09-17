import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT, type SourceFile, sourcesOf } from './tree';

// A fork owner runs the pipeline in their own namespace and publishes files to GitLab Pages, which
// runs nothing. The service renders a report per request, so it needs an adapter and a route that
// is not prerendered — and a fork that inherited either would build something its host cannot
// serve. The two builds are kept apart by having a config each, and this is what holds them apart:
// the fork's names no adapter, every route it has prerenders, and the pipeline builds it with no
// `--config` at all.

const FORK = 'astro.config.ts';
const SERVICE = 'astro.config.service.ts';

/** The directory each config hands Astro, whose `pages/` is the whole of what that build routes. */
const FORK_SRC = 'src/web';
const SERVICE_SRC = 'src/service';
const FORK_ROUTES = `${FORK_SRC}/pages`;
const SERVICE_ROUTES = `${SERVICE_SRC}/pages`;

const config = (name: string): string => readFileSync(join(ROOT, name), 'utf8');

const scripts = (): Record<string, string> =>
  JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts ?? {};

/** A build that answers a request rather than writing a file: the adapter is what makes one. */
const NAMES_AN_ADAPTER = /\badapter\s*:/;
const OUTPUT = /\boutput\s*:\s*'(\w+)'/;
// Named as a constant in one config and inline in the other, which is one field either way.
const SRC_DIR = /\bsrcDir\s*[:=]\s*'([^']+)'/;

/** A route Astro renders on demand rather than at build time. */
const ON_DEMAND = /\bexport\s+const\s+prerender\s*=\s*false/;

/** A module under the service, named by a file elsewhere: on the alias, or relative to wherever it sits. */
const REACHES_THE_SERVICE = /\b(?:from|import)\s*\(?\s*['"](?:~\/|(?:\.\.?\/)+)service\//;

const routesIn = (dir: string): SourceFile[] =>
  sourcesOf('browser').filter(({ name }) => name.startsWith(`${dir}/`) && name.endsWith('.astro'));

/** The step the `pages` job builds the site with, which is the only build a fork ever runs. */
const pagesJobBuild = (): string => {
  const job = readFileSync(join(ROOT, '.gitlab-ci.yml'), 'utf8').split(/^pages:$/m)[1] ?? '';
  const step = job
    .split('\n')
    .map((line) => line.replace(/^\s*-\s*/, '').trim())
    .find((line) => /^pnpm astro:build\b/.test(line));

  if (!step) throw new Error('the pages job has no `pnpm astro:build` step');
  return step;
};

describe('the build a fork runs', () => {
  it('writes files and nothing that answers a request, so GitLab Pages can serve all of it', () => {
    expect(OUTPUT.exec(config(FORK))?.[1]).toBe('static');
    expect(config(FORK)).not.toMatch(NAMES_AN_ADAPTER);
  });

  it('prerenders every route it has, there being no server in a fork to render one later', () => {
    const onDemand = routesIn(FORK_ROUTES).filter(({ source }) => ON_DEMAND.test(source));

    expect(onDemand.map(({ name }) => name)).toEqual([]);
  });

  it('never sees the service’s routes, they being under a directory it does not route', () => {
    expect(SRC_DIR.exec(config(FORK))?.[1]).toBe(`./${FORK_SRC}`);
    expect(routesIn(SERVICE_ROUTES).map(({ name }) => name)).not.toEqual([]);
  });

  it('is the one the pipeline builds, with no other config named', () => {
    expect(scripts()['astro:build']).toBe('astro build');
    expect(pagesJobBuild()).toBe('pnpm astro:build');
  });

  // A config of its own keeps the service's adapter out of the fork. What it does not keep out is
  // an import: a component the fork renders, reaching one module under `src/service/`, puts the
  // store — and the database behind it — in a build published by GitLab Pages, which runs nothing.
  it('reaches nothing under the service, there being no server in a fork to answer for one', () => {
    const reaching = sourcesOf('compiled')
      .filter(({ name, source }) => !name.startsWith(`${SERVICE_SRC}/`) && REACHES_THE_SERVICE.test(source))
      .map(({ name }) => name);

    expect(reaching).toEqual([]);
  });

  // Every rule above is about the fork config alone, and each reads as met on a repo with no
  // service in it at all. This is the other half: the service is what needs the two things the
  // fork refuses, and it asks for them in a config of its own rather than a flag on the fork's.
  it('is not the build the service runs, which needs both of the things it refuses', () => {
    expect(OUTPUT.exec(config(SERVICE))?.[1]).toBe('server');
    expect(config(SERVICE)).toMatch(NAMES_AN_ADAPTER);
    expect(SRC_DIR.exec(config(SERVICE))?.[1]).toBe(`./${SERVICE_SRC}`);
    expect(scripts()['service:build']).toContain(SERVICE);
  });

  // The rules above read patterns over two configs and a route, and a pattern that matches nothing
  // reads as a config that asks for nothing. These are the spellings the two are written in.
  it.each([
    ['an adapter', NAMES_AN_ADAPTER, "  adapter: node({ mode: 'standalone' }),", true],
    ['no adapter in a mention of one', NAMES_AN_ADAPTER, '// The fork build names no adapter.', false],
    ['a source directory named inline', SRC_DIR, "  srcDir: './src/service',", true],
    ['one bound to a constant first', SRC_DIR, "const srcDir = './src/web';", true],
    ['a route rendered on demand', ON_DEMAND, 'export const prerender = false;', true],
    ['one prerendered by saying so', ON_DEMAND, 'export const prerender = true;', false],
    ['the service reached on the alias', REACHES_THE_SERVICE, "import { openStore } from '~/service/store';", true],
    ['one reached relatively', REACHES_THE_SERVICE, "import { reportFor } from '../../../service/reports';", true],
    ['not a service of somebody else’s', REACHES_THE_SERVICE, "import { track } from 'analytics-service/browser';", false], // prettier-ignore
    ['not one named outside an import', REACHES_THE_SERVICE, "const where = '~/service/store';", false],
  ])('finds %s', (_case, pattern, line, expected) => {
    expect(pattern.test(line)).toBe(expected);
  });
});

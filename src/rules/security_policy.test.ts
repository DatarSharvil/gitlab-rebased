import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import service from '../../astro.config.service';
import { ROOT, sourcesOf } from './tree';

const CONFIG = 'astro.config.service.ts';

const DIRECTIVES = [
  "default-src 'self'",
  "img-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "object-src 'none'",
];

const THE_ENTRY = 'src/service/running/serve.ts';

const STARTS_THE_ENTRY = /^CMD\s.*\bsrc\/service\/running\/serve\.ts\b/m;

/** Astro's runtime ways of widening `script-src` for one page. */
const WIDENS_SCRIPTS = /\binsertScriptResource\s*\(|\binsertDirective\s*\(\s*[`'"]script-src/;

const csp = () => {
  const policy = service.security?.csp;

  return typeof policy === 'object' ? policy : undefined;
};

const scripts = (): Record<string, string> =>
  JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts ?? {};

const dockerfile = (): string => readFileSync(join(ROOT, 'Dockerfile'), 'utf8');

const directives = (): readonly string[] => csp()?.directives ?? [];

describe('the policy the service answers with', () => {
  it('names every directive a page is held to', () => {
    expect(
      DIRECTIVES.filter((directive) => !directives().includes(directive)),
      `${CONFIG} no longer names these in security.csp.directives. Every service page is held to each of them; a page that needs more adds it at runtime, for itself, as instancePolicy does.`,
    ).toEqual([]);
  });

  it('hashes the scripts Astro leaves as written, and allows no other inline script', () => {
    expect(
      csp()?.scriptDirective?.hashes?.length,
      `${CONFIG} hashes no is:inline script, so the policy refuses the theme class.`,
    ).toBeGreaterThan(0);
  });

  it('names no script origin but this one, so no third-party script runs beside a token', () => {
    const widening = sourcesOf('service').filter(({ source }) => WIDENS_SCRIPTS.test(source));

    expect(
      [
        ...(csp()?.scriptDirective?.resources ?? []),
        ...directives().filter((directive) => directive.startsWith('script-src')),
        ...widening.map(({ name }) => name),
      ],
      'These widen script-src beyond this origin and the hashes. A page holding a token runs no script from elsewhere.',
    ).toEqual([]);
  });

  it('allows inline style in an attribute alone, which is where ECharts positions a tooltip', () => {
    expect(
      csp()?.styleDirective?.resources,
      `${CONFIG} widens style-src beyond an inline style attribute: a style element the policy does not hash is one a report could inject.`,
    ).toEqual([{ resource: "'unsafe-inline'", kind: 'attribute' }]);
  });

  it('is started from the entry that secures every response, files included', () => {
    expect(
      [
        ...(scripts()['service:start']?.includes(THE_ENTRY) ? [] : ['package.json’s service:start']),
        ...(STARTS_THE_ENTRY.test(dockerfile()) ? [] : ['the Dockerfile’s CMD']),
      ],
      `The service starts some other way than through ${THE_ENTRY}. @astrojs/node serves built files before the middleware runs, so only that entry puts the security headers on them.`,
    ).toEqual([]);
  });
});

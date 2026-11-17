import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { measured, type PagePolicy } from '~/service/measuring/measurement';
import service from '../../astro.config.service';
import { ROOT, scripts, sourcesOf } from './tree';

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

const WIDENS_STYLES = /\binsertStyleResource\s*\(|\binsertDirective\s*\(\s*[`'"]style-src/;

const MEASUREMENT = 'src/service/measuring/measurement.ts';

const MEASURES = /\bmeasured\s*\(/;

const GRANTING_ROUTES = ['src/service/pages/authorised.astro', 'src/service/pages/gather.astro'];

const STORY = 'src/web/index/';

/** Stories and the fixtures only they import, none of which the service serves. */
const STORYBOOK_ONLY = /\.stories\.ts$|\/(?:figureFixtures|frameStorybook)\.ts$/;

/** A `data:` image, as a URL a page loads or a CSS `url()`. */
const DATA_IMAGE = /data:image\//;

const MEASURED_ENV = {
  REBASED_GTM_CONTAINER_ID: 'GTM-NJXWQL',
  REBASED_ONETRUST_DOMAIN_ID: '7f944245-c5cd-4eed-a90e-dd955adfdd08',
};

const CONSENT_ONLY_ENV = { REBASED_ONETRUST_DOMAIN_ID: '01a18d63-908e-7b8f-89b2-309caaa4347c-test' };

const THE_TAGS = /google|analytics\.gitlab\.com|run\.app/;

const csp = () => {
  const policy = service.security?.csp;

  return typeof policy === 'object' ? policy : undefined;
};

const dockerfile = (): string => readFileSync(join(ROOT, 'Dockerfile'), 'utf8');

const directives = (): readonly string[] => csp()?.directives ?? [];

const widenedBy = (pattern: RegExp): string[] =>
  sourcesOf('service')
    .filter(({ name, source }) => name !== MEASUREMENT && pattern.test(source))
    .map(({ name }) => name);

const aMeasuredPage = (env: Record<string, string> = MEASURED_ENV) => {
  const scripts: string[] = [];
  const styles: string[] = [];
  const inserted: string[] = [];
  const policy: PagePolicy = {
    insertDirective: (directive) => inserted.push(directive),
    insertScriptResource: (entry) => scripts.push(typeof entry === 'string' ? entry : entry.resource),
    insertStyleResource: (entry) => styles.push(typeof entry === 'string' ? entry : `${entry.kind} ${entry.resource}`),
  };

  measured(policy, env);
  return { scripts, styles, inserted };
};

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

  it('widens script and style for no page but a measured one', () => {
    expect(
      [
        ...(csp()?.scriptDirective?.resources ?? []),
        ...directives().filter((directive) => directive.startsWith('script-src')),
        ...widenedBy(WIDENS_SCRIPTS),
        ...widenedBy(WIDENS_STYLES),
      ],
      `These widen script-src or style-src beyond this origin and the hashes. A third-party script reaches the page through ${MEASUREMENT} alone.`,
    ).toEqual([]);
  });

  it('lets a measured page load script from Tag Manager and OneTrust, and from nowhere else', () => {
    expect(
      aMeasuredPage().scripts,
      `${MEASUREMENT} lets a page load script from somewhere new. #224 made the jar a reference no script can use, which is what let #230 add these two; any other third party is argued for in its own issue.`,
    ).toEqual(["'self'", 'https://www.googletagmanager.com', 'https://cdn.cookielaw.org']);
  });

  it('lets a page with a OneTrust domain and no Tag Manager container reach OneTrust alone', () => {
    const page = aMeasuredPage(CONSENT_ONLY_ENV);

    expect(page.scripts, `${MEASUREMENT} loads a script beside OneTrust with no container set.`).toEqual([
      "'self'",
      'https://cdn.cookielaw.org',
    ]);
    expect(
      page.inserted.filter((directive) => THE_TAGS.test(directive)),
      `${MEASUREMENT} lets a page reach Google or GitLab's server container with no container set.`,
    ).toEqual([]);
  });

  it('lets a measured page take the style elements OneTrust writes, and no other style', () => {
    expect(
      aMeasuredPage().styles,
      `${MEASUREMENT} widens style beyond the elements OneTrust writes, and every page it measures with them.`,
    ).toEqual(["element 'self'", "element 'unsafe-inline'"]);
  });

  it('measures no page that obtains a gather grant, which a third-party script could read out of the tab', () => {
    const granting = sourcesOf('routes').filter(({ name }) => GRANTING_ROUTES.includes(name));

    expect(
      granting.map(({ name }) => name),
      'A route that obtains a gather grant has moved: name it here.',
    ).toEqual(GRANTING_ROUTES);
    expect(
      granting.filter(({ source }) => MEASURES.test(source)).map(({ name }) => name),
      'These routes hold or obtain a gather grant in sessionStorage, which any script on the page reads. Measure them nowhere.',
    ).toEqual([]);
  });

  it('allows inline style in an attribute alone, which is where ECharts positions a tooltip', () => {
    expect(
      csp()?.styleDirective?.resources,
      `${CONFIG} widens style-src beyond an inline style attribute: a style element the policy does not hash is one a report could inject.`,
    ).toEqual([{ resource: "'unsafe-inline'", kind: 'attribute' }]);
  });

  it('serves a story that loads no data: image, which img-src refuses', () => {
    expect(
      sourcesOf('web')
        .filter(({ name }) => name.startsWith(STORY) && !STORYBOOK_ONLY.test(name))
        .filter(({ source }) => DATA_IMAGE.test(source))
        .map(({ name }) => name),
      "The service's img-src names no data:, so the browser refuses these images. Draw them as inline SVG or on a canvas.",
    ).toEqual([]);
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

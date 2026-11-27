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

const SIGN_IN_RETURN = 'src/service/pages/authorised.astro';

const STORY = 'src/web/index/';

/** Stories and the fixtures only they import, none of which the service serves. */
const STORYBOOK_ONLY = /\.stories\.ts$|\/figureFixtures\.ts$/;

/** A `data:` image, as a URL a page loads or a CSS `url()`. */
const DATA_IMAGE = /data:image\//;

const DRAWN_IMAGES = 'src/service/securing/drawnImages.ts';

const ROUTED = /\bimport Layout from '~\/web\/layouts\/Layout\.astro'/;

const ALLOWS_DRAWN_IMAGES = /\ballowImagesDrawnHere\s*\(/;

const PAGE_POLICY = 'src/service/securing/pagePolicy.ts';

const RECORDS_ITS_POLICY = /\brecorded\s*\(\s*Astro\.csp\s*\)/g;

const HANDS_LAYOUT_ITS_POLICY = /<Layout\b[^>]*\spolicy=\{/;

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
    .filter(({ name, source }) => name !== MEASUREMENT && name !== PAGE_POLICY && pattern.test(source))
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

  it('measures no page that finishes a sign-in, whose code and verifier a third-party script could read', () => {
    const route = sourcesOf('routes').find(({ name }) => name === SIGN_IN_RETURN);

    expect(route, 'The route that exchanges a sign-in code has moved: name it here.').toBeDefined();
    expect(
      MEASURES.test(route?.source ?? ''),
      'This route reads the sign-in code off its address and its verifier out of sessionStorage, both of which any script on the page reads. Measure it nowhere.',
    ).toBe(false);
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

  it('tells Layout every policy a routed page inserts, so the router loads a page whose policy differs in full', () => {
    const routed = sourcesOf('routes').filter(({ source }) => ROUTED.test(source));

    expect(routed.length, 'No route renders through Layout.').toBeGreaterThan(0);
    expect(
      routed
        .filter(
          ({ source }) =>
            !HANDS_LAYOUT_ITS_POLICY.test(source) || source.replace(RECORDS_ITS_POLICY, '').includes('Astro.csp'),
        )
        .map(({ name }) => name),
      `A browser holds a page to the policy it loaded with, and the router swaps the next page in under it. Insert into a route's policy only through recorded(Astro.csp) from ${PAGE_POLICY}, and hand Layout its record as policy, which the router compares.`,
    ).toEqual([]);
  });

  it('lets every page the router hops between show the image the dashboard draws, so it hops rather than loads', () => {
    const routes = sourcesOf('routes');

    expect(
      routes.filter(({ source }) => ROUTED.test(source) !== ALLOWS_DRAWN_IMAGES.test(source)).map(({ name }) => name),
      `A route rendering through Layout without blob: in its img-src differs in policy from the dashboard, which the router then loads in full rather than carrying the gate field across: call allowImagesDrawnHere from ${DRAWN_IMAGES} in every such route, and in no other.`,
    ).toEqual([]);
    expect(
      sourcesOf('service')
        .filter(({ name, source }) => name !== DRAWN_IMAGES && /\bblob:/.test(source))
        .map(({ name }) => name),
      `These widen a policy to blob: beside ${DRAWN_IMAGES}.`,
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

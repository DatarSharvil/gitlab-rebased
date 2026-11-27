import { expect, type Page, type Request, test } from '@playwright/test';
import { OPERATOR_PATH, UNLOCK_PATH } from '~/service/operator/operating';
import { NAVIGATED_PAGES, pageHref } from '~/web/components/sitePages';
import { instanceUrl } from './instance';
import { paintedIslands, subject, year } from './served_pages';
import { signedIn } from './signed_in';
import { storedAs, theLastLoaded } from './stored_reports';

interface Asked {
  readonly of: string;
  readonly method: 'GET' | 'POST' | 'DELETE';
  readonly path: (subject: string) => string;
  readonly headers?: Record<string, string>;
  readonly status: number;
}

const EVERY_ROUTE: readonly Asked[] = [
  { of: 'the landing page', method: 'GET', path: () => '/', status: 200 },
  { of: 'the page signing in returns to', method: 'GET', path: () => '/authorised', status: 200 },
  { of: 'the operator’s page, signed out', method: 'GET', path: () => OPERATOR_PATH, status: 404 },
  { of: 'the gate in front of it, signed out', method: 'GET', path: () => UNLOCK_PATH, status: 404 },
  { of: 'a report', method: 'GET', path: (at) => `/${at}/${year()}`, status: 200 },
  { of: 'a report spelled another way', method: 'GET', path: (at) => `/${at.toUpperCase()}/${year()}`, status: 302 },
  { of: 'nobody’s report', method: 'GET', path: (at) => `/not-${at}/${year()}`, status: 404 },
  { of: 'Bug run', method: 'GET', path: () => '/bug-run', status: 200 },
  { of: 'the Bug run leaderboard', method: 'GET', path: () => '/bug-run/leaderboard?page=x&q=%25', status: 200 },
  { of: 'a session nobody holds', method: 'GET', path: () => '/session', status: 204 },
  { of: 'a session opened with no credential', method: 'POST', path: () => '/session', status: 401 },
  { of: 'a session ended that was never held', method: 'DELETE', path: () => '/session', status: 204 },
  { of: 'a write carrying a cookie from another origin', method: 'POST', path: () => '/runs', headers: { cookie: 'a=b', origin: 'https://another-site.example' }, status: 403 }, // biome-ignore format: one route a line
  { of: 'the readiness probe', method: 'GET', path: () => '/up', status: 200 },
  { of: 'the liveness probe', method: 'GET', path: () => '/live', status: 200 },
  { of: 'a file served as it is on disk', method: 'GET', path: () => '/favicon.ico', status: 200 },
];

const A_BUILT_SCRIPT = /\/_astro\/[\w.-]+\.js/;

const SECURITY_HEADERS: Record<string, RegExp> = {
  'x-content-type-options': /^nosniff$/,
  'referrer-policy': /^strict-origin-when-cross-origin$/,
  'strict-transport-security': /^max-age=\d{8,}/,
  'cross-origin-opener-policy': /^same-origin$/,
  'content-security-policy': /(?:^|;)\s*frame-ancestors 'none'\s*(?:;|$)/,
};

const servicePages = async (): Promise<string[]> => {
  const at = `/${await subject()}/${year()}`;

  return [
    '/',
    '/authorised',
    '/bug-run',
    '/bug-run/leaderboard',
    ...NAVIGATED_PAGES.map(({ path }) => pageHref(at, path)),
  ];
};

const watching = async (page: Page): Promise<string[]> => {
  const problems: string[] = [];

  page.on('console', (message) => {
    if (/Content Security Policy/i.test(message.text())) problems.push(`${page.url()}: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror on ${page.url()}: ${error.message}`));
  await page.exposeBinding('violated', ({ frame }, what: string) => problems.push(`${frame.url()}: ${what}`));
  await page.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (event) =>
      (window as unknown as { violated: (what: string) => void }).violated(
        `${event.effectiveDirective} refused ${event.blockedURI}`,
      ),
    ),
  );
  return problems;
};

const A_VIEWER = { account: 8_100_020, username: 'rebased-policy-viewer' };

const HOUR_MS = 3_600_000;

test.describe('the policy a page is rendered with', () => {
  for (const signed of ['signed out', 'signed in']) {
    test(`renders every service page without a policy violation, ${signed}`, async ({ page, context, baseURL }) => {
      if (signed === 'signed in') await signedIn(context, baseURL ?? '', A_VIEWER, HOUR_MS);
      const problems = await watching(page);

      for (const path of await servicePages()) {
        const response = await page.goto(path, { waitUntil: 'load' });

        expect(response?.headers()['content-security-policy'], `the policy ${path} is rendered with`).toContain(
          "default-src 'self'",
        );
        await expect.poll(() => page.evaluate(paintedIslands), { timeout: 20_000 }).toBeGreaterThan(0);
      }
      await page.getByRole('link', { name: 'Dashboard' }).first().click();
      await expect.poll(() => page.evaluate(paintedIslands), { timeout: 20_000 }).toBeGreaterThan(0);
      expect((await page.goto(`/not-${await subject()}/${year()}`))?.status(), 'nobody’s report').toBe(404);

      expect(problems).toEqual([]);
    });
  }
});

const A_THIRD_PARTY = 'https://third-party.invalid';

const SOMEBODY_WITH_A_TRACKER = { account: 8_100_021, username: 'rebased-image-elsewhere' };

test.describe('the images a page loads', () => {
  let held: { year: string; instanceUrl: string };

  test.beforeAll(async () => {
    const seeded = await theLastLoaded();
    const report = seeded.report as { user_info: object };
    const elsewhere = (who: string) => `${A_THIRD_PARTY}/${who}.png`;

    held = { year: seeded.year, instanceUrl: seeded.provenance.instanceUrl };
    await storedAs(
      {
        ...seeded,
        report: {
          ...report,
          user_info: { ...report.user_info, avatarUrl: elsewhere('subject') },
          user_details: { users: [{ username: 'a-colleague', avatarUrl: elsewhere('them') }] },
        },
      },
      { ...SOMEBODY_WITH_A_TRACKER, years: [seeded.year] },
    );
  });

  test('loads no image from outside this origin and the instance', async ({ page, baseURL }) => {
    const at = `/${SOMEBODY_WITH_A_TRACKER.username}/${held.year}`;
    const allowed = new Set([baseURL ?? '', instanceUrl(), held.instanceUrl].map((url) => new URL(url).origin));
    const loaded = new Set<Request>();

    page.on('request', (request) => {
      if (request.resourceType() === 'image') loaded.add(request);
    });
    page.on('requestfailed', (request) => {
      if (/csp/i.test(request.failure()?.errorText ?? '')) loaded.delete(request);
    });
    for (const { path } of NAVIGATED_PAGES) {
      await page.goto(pageHref(at, path), { waitUntil: 'load' });
      await expect.poll(() => page.evaluate(paintedIslands), { timeout: 20_000 }).toBeGreaterThan(0);
    }
    await page.goto(pageHref(at, 'dashboard'), { waitUntil: 'load' });
    await expect(page.locator(`img[src="${A_THIRD_PARTY}/subject.png"]`).first(), 'the subject').toBeAttached();
    await expect(page.locator(`img[src="${A_THIRD_PARTY}/them.png"]`), 'a profile stored before none were').toHaveCount(
      0,
    );

    // Chromium announces a request the policy refuses, and only then fails it as `csp`.
    await expect
      .poll(() => [...loaded].map((request) => request.url()).filter((url) => !allowed.has(new URL(url).origin)))
      .toEqual([]);
  });
});

const AN_OWNER = { account: 8_100_022, username: 'rebased-backdrop-owner' };

const AN_OWNER_HERE = { account: 8_100_024, username: 'rebased-backdrop-owner-here' };

const backdropLoads = () => {
  const backdrop = document.getElementById('gate-backdrop');
  const url = /^url\("(blob:[^"]+)"\)$/.exec(backdrop ? getComputedStyle(backdrop).backgroundImage : '')?.[1];
  if (!url) return Promise.resolve('no still drawn');

  return new Promise<string>((done) => {
    const image = new Image();
    image.onload = () => done('loaded');
    image.onerror = () => done('refused');
    image.src = url;
  });
};

test.describe('the still of the gate field the dashboard stands on', () => {
  let at = '';
  let here = '';

  test.beforeAll(async () => {
    const seeded = await theLastLoaded();

    await storedAs(seeded, { ...AN_OWNER, years: [seeded.year] });
    await storedAs(seeded, {
      ...AN_OWNER_HERE,
      years: [seeded.year],
      provenance: { ...seeded.provenance, instanceUrl: instanceUrl() },
    });
    at = `/${AN_OWNER.username}/${seeded.year}`;
    here = `/${AN_OWNER_HERE.username}/${seeded.year}`;
  });

  test('loads on a dashboard opened at its address', async ({ page }) => {
    const problems = await watching(page);

    await page.goto(pageHref(at, 'dashboard'), { waitUntil: 'load' });

    await expect.poll(() => page.evaluate(backdropLoads)).toBe('loaded');
    expect(problems).toEqual([]);
  });

  test('loads on a dashboard of a year from this instance, the router keeping the home page’s policy', async ({
    page,
    baseURL,
  }) => {
    await signedIn(page.context(), baseURL ?? '', AN_OWNER_HERE, HOUR_MS);
    const problems = await watching(page);

    await page.goto('/', { waitUntil: 'load' });
    await page.evaluate(() => Reflect.set(window, 'notReloaded', true));
    await page.getByRole('link', { name: /^Open / }).click();
    await page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Dashboard' }).click();
    await expect(page).toHaveURL(new RegExp(`${pageHref(here, 'dashboard')}$`));

    expect(await page.evaluate(() => Reflect.get(window, 'notReloaded')), 'a page the router swapped in').toBe(true);
    await expect.poll(() => page.evaluate(backdropLoads)).toBe('loaded');
    expect(
      problems.filter((problem) => /refused blob:|image 'blob:/.test(problem)),
      'the fixture’s other images name gitlab.com, whatever instance the year is stored under',
    ).toEqual([]);
  });
});

const AN_OWNER_ELSEWHERE = { account: 8_100_023, username: 'rebased-owner-elsewhere' };

test.describe('a year gathered on another instance than the service’s', () => {
  let at = '';
  let elsewhere = '';

  test.beforeAll(async () => {
    const seeded = await theLastLoaded();
    const report = seeded.report as { user_info: object };

    elsewhere = new URL(seeded.provenance.instanceUrl).origin;
    await storedAs(
      { ...seeded, report: { ...report, user_info: { ...report.user_info, avatarUrl: `${elsewhere}/subject.png` } } },
      { ...AN_OWNER_ELSEWHERE, years: [seeded.year] },
    );
    at = `/${AN_OWNER_ELSEWHERE.username}/${seeded.year}`;
  });

  test('loads every image of the dashboard reached from the home page through the year', async ({ page, baseURL }) => {
    expect(elsewhere, 'the seeded year is from the service’s own instance').not.toBe(new URL(instanceUrl()).origin);
    await signedIn(page.context(), baseURL ?? '', AN_OWNER_ELSEWHERE, HOUR_MS);
    const fetched: string[] = [];
    await page.route(`${elsewhere}/**`, (route) => {
      fetched.push(route.request().url());
      return route.fulfill({ status: 404 });
    });
    const problems = await watching(page);

    await page.goto('/', { waitUntil: 'load' });
    await page.getByRole('link', { name: /^Open / }).click();
    await page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Dashboard' }).click();
    await expect(page).toHaveURL(new RegExp(`${pageHref(at, 'dashboard')}$`));
    await expect.poll(() => page.evaluate(paintedIslands), { timeout: 20_000 }).toBeGreaterThan(0);

    await expect.poll(() => fetched.length, 'an image from the year’s instance, asked for').toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(backdropLoads)).toBe('loaded');
    expect(problems).toEqual([]);
  });
});

test.describe('what every response carries', () => {
  test('answers every response, endpoints and errors included, with the security headers', async ({ request }) => {
    const at = await subject();
    const script = (await (await request.get('/')).text()).match(A_BUILT_SCRIPT)?.[0];
    const built: Asked = { of: 'a script the build wrote', method: 'GET', path: () => script ?? '', status: 200 };

    expect(script, 'a script the landing page loads').toBeDefined();
    for (const { of, method, path, headers, status } of [...EVERY_ROUTE, built]) {
      const response = await request.fetch(path(at), { method, headers, maxRedirects: 0 });

      expect.soft(response.status(), of).toBe(status);
      for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
        expect.soft(response.headers()[name] ?? '', `${name} on ${of}`).toMatch(value);
      }
    }
  });
});

import { type APIResponse, expect, type Page, test } from '@playwright/test';
import { PASSWORD_FIELD, RETURN_FIELD } from '~/service/gating/gate';
import { openStore, type ReportAddress } from '~/service/serving/store';
import { NAVIGATED_PAGES, pageHref, SITE_PAGES } from '~/web/components/sitePages';
import { GATE_PASSWORD, gatedUrl } from './gated';
import { privateRecordsIn, serialisedProps } from './page_source';
import { paintedIslands, subject, year } from './served_pages';
import { aSeededReport, storedAs } from './stored_reports';

const held = async (): Promise<ReportAddress[]> => {
  const store = openStore();

  try {
    return await store.list();
  } finally {
    await store.close();
  }
};

const servedPage = async (): Promise<string> => `/${await subject()}/${year()}`;

const PAGE_READS = [
  { path: '', of: 'GitLabRebasedStory' },
  { path: 'overview', of: 'Discover your contributions' },
  { path: 'stats', of: 'See your merge requests, issues, and epics stats' },
  { path: 'social', of: 'Explore your collaboration network' },
  { path: 'code', of: 'Dive deep into your code contributions' },
  { path: 'data', of: 'Story figures' },
];

const SOMEBODY_WITH_TWO_YEARS = {
  account: 8_100_003,
  username: 'rebased-two-years',
  years: [String(new Date().getFullYear() - 1), String(new Date().getFullYear() - 2)],
};

test.beforeAll(async () => {
  await storedAs(await aSeededReport(), SOMEBODY_WITH_TWO_YEARS);
});

const meta = (source: string, attribute: string, name: string): string | undefined =>
  new RegExp(`<meta ${attribute}="${name}" content="([^"]*)"`).exec(source)?.[1];

const navbar = (source: string): string =>
  source
    .slice(source.indexOf('<nav id="main-navbar"'), source.indexOf('<main'))
    .replaceAll(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');

test.describe('a report served at a URL', () => {
  test('names its subject in the first response, before a crawler has run anything', async ({ request }) => {
    const username = await subject();
    const response = await request.get(await servedPage());
    const source = await response.text();

    expect(response.status()).toBe(200);
    expect(source).toContain(`<title>GitLab Rebased ${year()} - @${username}`);
    expect(source).toContain(`@${username}`);
    for (const [attribute, name] of [
      ['property', 'og:title'],
      ['name', 'twitter:title'],
      ['property', 'og:description'],
      ['name', 'twitter:description'],
    ]) {
      expect(meta(source, attribute, name), `${name} in the first response`).toContain(`@${username}`);
    }
  });

  test('is every page the fork publishes, each at the subject’s address', async ({ request }) => {
    const at = `/${await subject()}/${year()}`;

    expect(PAGE_READS.map(({ path }) => path)).toEqual(SITE_PAGES.map(({ path }) => path));
    for (const { path, of } of PAGE_READS) {
      const href = pageHref(at, path);
      const response = await request.get(href);
      const source = await response.text();

      expect(response.status(), href).toBe(200);
      expect(source, `${href} is the page it says it is`).toContain(of);
      if (NAVIGATED_PAGES.some((page) => page.path === path)) {
        expect(source, `${href} is the current page in its own navbar`).toMatch(
          new RegExp(`href="${href}"[^>]*aria-current="page"`),
        );
      }
    }
  });

  test('publishes no private record on any of its pages', async ({ request }) => {
    const at = `/${await subject()}/${year()}`;

    for (const { path } of NAVIGATED_PAGES) {
      const href = pageHref(at, path);
      const islands = serialisedProps(await (await request.get(href)).text());

      expect(islands.length, href).toBeGreaterThan(0);
      expect(islands.flatMap(privateRecordsIn), href).toEqual([]);
    }
  });

  test('keeps the subject in every link a reader moves by', async ({ request }) => {
    const at = `/${await subject()}/${year()}`;
    const source = await (await request.get(`${at}/stats`)).text();
    const moving = [...source.matchAll(/<a\s[^>]*data-astro-prefetch[^>]*>/g)].flatMap(
      ([link]) => /href="([^"]*)"/.exec(link)?.[1] ?? [],
    );

    expect([...new Set(moving)].sort()).toEqual(NAVIGATED_PAGES.map(({ path }) => pageHref(at, path)).sort());
  });

  test('offers no preview image, there being none yet that would be about its subject', async ({ request }) => {
    const source = await (await request.get(await servedPage())).text();

    expect(meta(source, 'name', 'twitter:card')).toBe('summary');
    expect(meta(source, 'property', 'og:image')).toBeUndefined();
    expect(meta(source, 'name', 'twitter:image')).toBeUndefined();
  });

  test('names the person its report is about, and not the person the service was built for', async ({ request }) => {
    const { username, years } = SOMEBODY_WITH_TWO_YEARS;
    const [held] = years;
    const built = await subject();
    const source = await (await request.get(`/${username}/${held}/social`)).text();

    expect(built).not.toBe(username);
    expect(source).toContain(`<title>GitLab Rebased ${held} - @${username}`);
    expect(navbar(source)).toContain(`GitLab Rebased`);
    expect(navbar(source)).toContain(held);
    expect(navbar(source)).not.toContain('@');
    expect(source).not.toContain(`@${built}`);
    const keyedOn = serialisedProps(source).flatMap((props) =>
      [...props.matchAll(/"currentUser":\[0,"([^"]*)"/g)].map(([, named]) => named),
    );

    expect(keyedOn.length).toBeGreaterThan(0);
    expect([...new Set(keyedOn)]).toEqual([username]);
  });

  for (const { of, spelled, at } of [
    { of: 'a path ending in a separator', spelled: (username: string) => username, at: '/code/' },
  ]) {
    test(`sends ${of} to the one address that page has`, async ({ request }) => {
      const username = await subject();
      const response = await request.get(`/${spelled(username)}/${year()}${at}`, { maxRedirects: 0 });

      expect(response.status()).toBe(302);
      expect(response.headers().location).toBe(`/${username}/${year()}/code`);
    });
  }

  test('answers for every report the store holds, of more than one subject and more than one year', async ({
    request,
  }) => {
    const reports = await held();

    const subjects = new Set(reports.map(({ subjectId }) => subjectId));
    const names = new Set(reports.map(({ username }) => username));

    expect(subjects.size).toBe(names.size);
    expect(names.size).toBeGreaterThan(1);
    expect(new Set(reports.map(({ year: of }) => of)).size).toBeGreaterThan(1);

    for (const { username, year: of } of reports) {
      const response = await request.get(`/${username}/${of}`);

      expect(response.status(), `/${username}/${of}`).toBe(200);
      expect(await response.text(), `/${username}/${of}`).toContain(`<title>GitLab Rebased ${of} - @${username}`);
    }
  });

  test('answers a page compressed, and a reader holding it with 304 and no body', async ({ request }) => {
    const at = await servedPage();
    const page = await request.get(at, { headers: { 'accept-encoding': 'br' } });
    const etag = page.headers().etag ?? '';
    const unchanged = await request.get(at, { headers: { 'if-none-match': etag } });

    expect(page.headers()['content-encoding']).toBe('br');
    expect(etag).toMatch(/^W\/"[^"]+"$/);
    expect(unchanged.status()).toBe(304);
    expect((await unchanged.body()).length).toBe(0);
  });

  test('answers for nobody else with a page saying so, rather than with somebody else’s', async ({ request }) => {
    const asked = `not-${await subject()}`;
    const response = await request.get(`/${asked}/${year()}`);
    const source = await response.text();

    expect(response.status()).toBe(404);
    expect(source).toContain(`<title>No GitLab Rebased ${year()} for @${asked}`);
    expect(source).toContain(`@${asked}`);
  });

  test('names its years as links, marking the one being read', async ({ page }) => {
    const { username, years } = SOMEBODY_WITH_TWO_YEARS;
    const [newest, older] = years;
    await page.goto(`/${username}/${older}`, { waitUntil: 'load' });

    const switcher = page.getByRole('navigation', { name: 'Years with a report' });
    await expect(switcher.getByRole('link', { name: older })).toHaveAttribute('aria-current', 'page');
    await expect(switcher.getByRole('link', { name: newest })).not.toHaveAttribute('aria-current');
  });

  test('sends an address carrying only a person to the newest year it holds of them', async ({ request }) => {
    const { username, years } = SOMEBODY_WITH_TWO_YEARS;
    const response = await request.get(`/${username}`, { maxRedirects: 0 });

    expect(response.status()).toBe(302);
    expect(response.headers().location).toBe(`/${username}/${years[0]}`);
  });

  test('offers every year it holds of a subject, from the year one of them is being read', async ({ request }) => {
    const { username, years } = SOMEBODY_WITH_TWO_YEARS;
    const [newest, older] = years;
    const source = await (await request.get(`/${username}/${older}`)).text();

    for (const held of years) {
      expect(source, `a link to ${held}`).toContain(`href="/${username}/${held}"`);
    }
    expect(source).toContain(`<title>GitLab Rebased ${older} - @${username}`);
    expect(await (await request.get(`/${username}/${newest}`)).text()).toContain(
      `<title>GitLab Rebased ${newest} - @${username}`,
    );
  });

  test('offers those years as the page of them a reader is on', async ({ request }) => {
    const { username, years } = SOMEBODY_WITH_TWO_YEARS;
    const [newest, older] = years;
    const source = await (await request.get(`/${username}/${older}/stats`)).text();

    expect(navbar(source)).toContain(`href="/${username}/${newest}/stats"`);
    expect(navbar(source)).toContain(`href="/${username}/${older}/stats"`);
  });

  test('offers those years at an address no report of theirs is at', async ({ request }) => {
    const { username, years } = SOMEBODY_WITH_TWO_YEARS;
    const response = await request.get(`/${username}/2019`);
    const source = await response.text();

    expect(response.status()).toBe(404);
    for (const held of years) {
      expect(source, `a link to ${held}`).toContain(`href="/${username}/${held}"`);
    }
  });

  // A rest parameter collects whatever follows the name, and the page names the year it is about.
  for (const asked of ['2024/and-more']) {
    test(`answers for "${asked}", which is no year, naming none`, async ({ request }) => {
      const { username } = SOMEBODY_WITH_TWO_YEARS;
      const response = await request.get(`/${username}/${asked}`);

      expect(response.status()).toBe(404);
      expect(await response.text()).toContain(`<title>No GitLab Rebased for @${username}`);
    });
  }

  test('renders the page it published, without a browser error', async ({ page }) => {
    const problems: string[] = [];

    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(`console.error: ${message.text()}`);
    });
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));

    await page.goto(await servedPage(), { waitUntil: 'load' });

    await expect.poll(() => page.evaluate(paintedIslands), { timeout: 20_000 }).toBeGreaterThan(0);
    expect(problems, 'browser errors on the served page').toEqual([]);
  });

  test('leaves the story for the dashboard under the subject, not for a page beside them', async ({ page }) => {
    const at = await servedPage();

    await page.goto(at, { waitUntil: 'load' });

    const onward = page.locator('main a', { hasText: 'Explore Full Dashboard' });

    await expect(onward).toHaveAttribute('href', pageHref(at, 'overview'));
    expect((await page.request.get(pageHref(at, 'overview'))).status()).toBe(200);
  });

  test('shows its subject the story, on the screen rather than merely in the document', async ({ page }) => {
    await page.goto(await servedPage(), { waitUntil: 'load' });

    const opening = page
      .locator('main')
      .getByText(`@${await subject()}`)
      .first();

    await expect(opening).toBeVisible();
    await expect(opening).toBeInViewport();
  });
});

const unlock = async (page: Page) => {
  await page.goto(`${gatedUrl()}/unlock`, { waitUntil: 'load' });
  await page.getByLabel('Password').fill(GATE_PASSWORD);
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page).not.toHaveURL(/\/unlock/);
};

test('unlocks the gate from a labelled password field and its Unlock button', async ({ page }) => {
  await unlock(page);
});

test('names the operator’s three forms by their buttons', async ({ page }) => {
  await unlock(page);
  await page.goto(`${gatedUrl()}/operator`, { waitUntil: 'load' });

  for (const name of ['Queue', 'List', 'Wipe']) {
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  }
});

test('answers every redirect with a path on this origin', async ({ request, baseURL }) => {
  const username = await subject();
  const served = new URL(baseURL ?? '').origin;
  const gated = new URL(gatedUrl()).origin;
  const unlocking = (to: string) =>
    request.post(`${gated}/unlock`, {
      form: { [PASSWORD_FIELD]: GATE_PASSWORD, [RETURN_FIELD]: to },
      headers: { origin: gated },
      maxRedirects: 0,
    });
  const asked: [string, string, () => Promise<APIResponse>][] = [
    [served, 'a person alone', () => request.get(`/${SOMEBODY_WITH_TWO_YEARS.username}`, { maxRedirects: 0 })],
    [served, 'another spelling', () => request.get(`/${username.toUpperCase()}/${year()}`, { maxRedirects: 0 })],
    [served, 'a trailing separator', () => request.get(`/${username}/${year()}/code/`, { maxRedirects: 0 })],
    [gated, 'a locked page', () => request.get(`${gated}/${username}/${year()}`, { maxRedirects: 0 })],
    [gated, 'a locked path of two slashes', () => request.get(`${gated}//example.com`, { maxRedirects: 0 })],
    [gated, 'an unlock sent back to a dot segment', () => unlocking('/.//example.com')],
    [gated, 'an unlock sent back to a backslash', () => unlocking('/\\example.com')],
  ];

  for (const [here, of, answer] of asked) {
    const response = await answer();
    const location = response.headers().location ?? '';

    expect([302, 303], of).toContain(response.status());
    expect(location, of).toMatch(/^\/(?![/\\])/);
    expect(new URL(location, here).origin, of).toBe(here);
  }
});

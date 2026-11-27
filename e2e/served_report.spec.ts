import { type APIResponse, expect, test } from '@playwright/test';
import { Pool } from 'pg';
import { PASSWORD_FIELD } from '~/service/operator/gate';
import { OPERATOR_PATH, UNLOCK_PATH } from '~/service/operator/operating';
import { databaseUrl, type ReportAddress } from '~/service/serving/store';
import { NAVIGATED_PAGES, pageHref } from '~/web/components/sitePages';
import { ARCHETYPE_EMBLEM, GATE_FIELD } from '~/web/layouts/sharedElements';
import type { PagePath } from '~/web/projections/pageData';
import { markLoaded, nextHop, notReloaded } from './hops';
import { GATE_PASSWORD } from './operator';
import { privateRecordsIn, serialisedProps } from './page_source';
import { paintedIslands, subject, year } from './served_pages';
import { anOperatorsSession, unlocked } from './signed_in';
import { aSeededReport, storedAs, theLastLoaded } from './stored_reports';

const SERVED = 'SELECT subject_id AS "subjectId", username, year FROM reports WHERE revealed';

const servedIn = async (sql: string, values: unknown[] = []): Promise<ReportAddress[]> => {
  const pool = new Pool({ connectionString: databaseUrl() });

  try {
    return (await pool.query<ReportAddress>(sql, values)).rows;
  } finally {
    await pool.end();
  }
};

const held = (): Promise<ReportAddress[]> => servedIn(SERVED);

/** Another spec deletes and gathers again a year of its own while this one runs. */
const stillServed = async ({ subjectId, year }: ReportAddress): Promise<boolean> =>
  (await servedIn(`${SERVED} AND subject_id = $1 AND year = $2`, [subjectId, year])).length > 0;

const servedPage = async (): Promise<string> => `/${await subject()}/${year()}`;

const PAGE_READS: Record<PagePath, string> = {
  '': 'HomepageStory',
  dashboard: 'at a glance',
  data: 'Story figures',
};

const SOMEBODY_WITH_TWO_YEARS = {
  account: 8_100_003,
  username: 'rebased-two-years',
  years: [String(new Date().getFullYear() - 1), String(new Date().getFullYear() - 2)],
};

const SOMEBODY_ELSE = { account: 8_100_004, username: 'rebased-somebody-else' };

test.beforeAll(async () => {
  const loaded = await theLastLoaded();

  await storedAs(await aSeededReport(), SOMEBODY_WITH_TWO_YEARS);
  await storedAs(loaded, { ...SOMEBODY_ELSE, years: [loaded.year] });
});

const meta = (source: string, attribute: string, name: string): string | undefined =>
  new RegExp(`<meta ${attribute}="${name}" content="([^"]*)"`).exec(source)?.[1];

const actionBar = (source: string): string => {
  const from = source.indexOf('<nav id="action-bar"');

  return source.slice(from, source.indexOf('</nav>', from)).replaceAll(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
};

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

    for (const [path, of] of Object.entries(PAGE_READS)) {
      const href = pageHref(at, path);
      const response = await request.get(href);
      const source = await response.text();

      expect(response.status(), href).toBe(200);
      expect(source, `${href} is the page it says it is`).toContain(of);
      if (path === '') expect(source, `${href} puts no action bar over the story`).not.toContain('id="action-bar"');
      else if (NAVIGATED_PAGES.some((page) => page.path === path)) {
        expect(actionBar(source), `${href} is the current page in its own action bar`).toMatch(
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
    const source = await (await request.get(`${at}/dashboard`)).text();
    const moving = [...source.matchAll(/<a\s[^>]*data-astro-prefetch[^>]*>/g)].flatMap(
      ([link]) => /href="([^"]*)"/.exec(link)?.[1] ?? [],
    );

    expect([...new Set(moving)].sort()).toEqual(NAVIGATED_PAGES.map(({ path }) => pageHref(at, path)).sort());
  });

  test('previews as its subject’s share card, at an address a crawler can fetch', async ({ request, baseURL }) => {
    const at = await servedPage();
    const source = await (await request.get(`${at}/dashboard`)).text();
    const image = meta(source, 'property', 'og:image') ?? '';
    const card = await request.get(image);

    expect(meta(source, 'name', 'twitter:card')).toBe('summary_large_image');
    expect(meta(source, 'name', 'twitter:image')).toBe(image);
    expect(image).toMatch(new RegExp(`^${baseURL}${at}/rebased\\.png\\?v=\\w+$`));
    expect(card.status()).toBe(200);
    expect(card.headers()['content-type']).toBe('image/png');
  });

  test('names the person its report is about, and not the person the service was built for', async ({ request }) => {
    const { username } = SOMEBODY_ELSE;
    const held = year();
    const built = await subject();
    const source = await (await request.get(`/${username}/${held}/dashboard`)).text();

    expect(built).not.toBe(username);
    expect(source).toContain(`<title>GitLab Rebased ${held} - @${username}`);
    expect(actionBar(source)).toContain(' on GitLab"');
    expect(actionBar(source)).not.toContain('@');
    expect(source).not.toContain(`@${built}`);
    const keyedOn = serialisedProps(source).flatMap((props) =>
      [...props.matchAll(/"currentUser":\[0,"([^"]*)"/g)].map(([, named]) => named),
    );

    expect(keyedOn.length).toBeGreaterThan(0);
    expect([...new Set(keyedOn)]).toEqual([username]);
  });

  for (const { of, spelled, at } of [
    { of: 'a path ending in a separator', spelled: (username: string) => username, at: '/dashboard/' },
  ]) {
    test(`sends ${of} to the one address that page has`, async ({ request }) => {
      const username = await subject();
      const response = await request.get(`/${spelled(username)}/${year()}${at}`, { maxRedirects: 0 });

      expect(response.status()).toBe(302);
      expect(response.headers().location).toBe(`/${username}/${year()}/dashboard`);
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

    for (const report of reports) {
      const { username, year: of } = report;
      const response = await request.get(`/${username}/${of}`);

      if (response.status() === 404 && !(await stillServed(report))) continue;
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

  test('names its years from the start screen’s lockup, marking the one being read', async ({ page }) => {
    const { username, years } = SOMEBODY_WITH_TWO_YEARS;
    const [newest, older] = years;
    await page.goto(`/${username}/${older}`, { waitUntil: 'load' });
    await page.getByRole('button', { name: `Rebased ${older}` }).click();

    await expect(page.getByRole('link', { name: older, exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('link', { name: newest, exact: true })).toHaveAttribute(
      'href',
      `/${username}/${newest}`,
    );
    await expect(page.getByRole('link', { name: newest, exact: true })).not.toHaveAttribute('aria-current');
  });

  test('switches year from the action bar through the router, the gate field and the emblem carried across', async ({
    page,
  }) => {
    const { username, years } = SOMEBODY_WITH_TWO_YEARS;
    const [newest, older] = years;
    const actionBar = page.locator('#action-bar');
    await page.goto(`/${username}/${older}/dashboard`, { waitUntil: 'load' });
    await markLoaded(page);

    await actionBar.getByRole('button', { name: older, exact: true }).click();
    const hop = nextHop(page);
    await actionBar.getByRole('link', { name: newest, exact: true }).click();

    expect(await hop).toMatchObject({
      left: expect.arrayContaining([GATE_FIELD, ARCHETYPE_EMBLEM]),
      arrived: expect.arrayContaining([GATE_FIELD, ARCHETYPE_EMBLEM]),
      animated: expect.arrayContaining([`::view-transition-group(${ARCHETYPE_EMBLEM})`]),
    });
    await expect(page).toHaveURL(new RegExp(`/${username}/${newest}/dashboard$`));
    expect(await notReloaded(page)).toBe(true);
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
    const offered = serialisedProps(source).join('');

    for (const held of years) {
      expect(offered, `a link to ${held}`).toContain(`"at":[0,"/${username}/${held}"]`);
    }
    expect(source).toContain(`<title>GitLab Rebased ${older} - @${username}`);
    expect(await (await request.get(`/${username}/${newest}`)).text()).toContain(
      `<title>GitLab Rebased ${newest} - @${username}`,
    );
  });

  test('offers those years as the page of them a reader is on', async ({ request }) => {
    const { username, years } = SOMEBODY_WITH_TWO_YEARS;
    const [newest, older] = years;
    const source = await (await request.get(`/${username}/${older}/dashboard`)).text();

    expect(actionBar(source)).toContain(`href="/${username}/${newest}/dashboard"`);
    expect(actionBar(source)).toContain(`href="/${username}/${older}/dashboard"`);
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

    const onward = page.getByRole('navigation', { name: 'Main menu' }).getByRole('link', { name: 'Dashboard' });

    await expect(onward).toHaveAttribute('href', pageHref(at, 'dashboard'));
    expect((await page.request.get(pageHref(at, 'dashboard'))).status()).toBe(200);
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

test('unlocks the gate from a labelled password field and its Unlock button', async ({ page, baseURL }) => {
  await unlocked(page, baseURL ?? '');
});

test('names the operator’s two forms by their buttons', async ({ page, baseURL }) => {
  await unlocked(page, baseURL ?? '');

  for (const name of ['Queue', 'Wipe']) {
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  }
});

test('answers every redirect with a path on this origin', async ({ request, baseURL }) => {
  const username = await subject();
  const served = new URL(baseURL ?? '').origin;
  const { cookie } = await anOperatorsSession();
  const asked: [string, () => Promise<APIResponse>][] = [
    ['a person alone', () => request.get(`/${SOMEBODY_WITH_TWO_YEARS.username}`, { maxRedirects: 0 })],
    ['another spelling', () => request.get(`/${username.toUpperCase()}/${year()}`, { maxRedirects: 0 })],
    ['a trailing separator', () => request.get(`/${username}/${year()}/dashboard/`, { maxRedirects: 0 })],
    ['the operator’s page, locked', () => request.get(OPERATOR_PATH, { headers: { cookie }, maxRedirects: 0 })],
    [
      'an unlock',
      () =>
        request.post(UNLOCK_PATH, {
          form: { [PASSWORD_FIELD]: GATE_PASSWORD },
          headers: { cookie, origin: served },
          maxRedirects: 0,
        }),
    ],
  ];

  for (const [of, answer] of asked) {
    const response = await answer();
    const location = response.headers().location ?? '';

    expect([302, 303], of).toContain(response.status());
    expect(location, of).toMatch(/^\/(?![/\\])/);
    expect(new URL(location, served).origin, of).toBe(served);
  }
});

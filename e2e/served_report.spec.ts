import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { readPublishedData } from '~/cli/published_data';
import { metricsPort } from '~/service/metrics/exposing';
import { openStore, type ReportAddress } from '~/service/serving/store';
import { pageHref, SITE_PAGES } from '~/web/components/sitePages';
import { privateRecordsIn, serialisedProps } from './page_source';
import { aSeededReport, storedAs } from './stored_reports';

/** The subject of the report last loaded, which is the one the assertions below are written about. */
const subject = async (): Promise<string> => (await readPublishedData()).user_info.username;

/** Every report the store holds, which is every one the service has to be able to answer for. */
const held = async (): Promise<ReportAddress[]> => {
  const store = openStore();

  try {
    return await store.list();
  } finally {
    await store.close();
  }
};

const year = (): string => {
  const path = join(dirname(fileURLToPath(import.meta.url)), '..', '.env');
  const found = /^PUBLIC_GITLAB_YEAR=(.*)$/m.exec(readFileSync(path, 'utf8'))?.[1]?.trim();

  if (!found) throw new Error(`${path} has no PUBLIC_GITLAB_YEAR — run \`pnpm fixtures:generate\` first`);
  return found;
};

/** The one report the service can answer for, addressed the way a shared link addresses it. */
const servedPage = async (): Promise<string> => `/${await subject()}/${year()}`;

const PAGE_READS = [
  { path: '', of: 'GitLabRebasedStory' },
  { path: 'overview', of: 'Discover your contributions' },
  { path: 'stats', of: 'See your merge requests, issues, and epics stats' },
  { path: 'social', of: 'Explore your collaboration network' },
  { path: 'code', of: 'Dive deep into your code contributions' },
  { path: 'impact', of: 'GitLabNetworkGraphFilters' },
];

const SOMEBODY_WITH_TWO_YEARS = {
  account: 8_100_003,
  username: 'rebased-two-years',
  /** Newest first, which is the order the store answers in and the order a reader is offered. */
  years: [String(new Date().getFullYear() - 1), String(new Date().getFullYear() - 2)],
};

test.beforeAll(async () => {
  await storedAs(await aSeededReport(), SOMEBODY_WITH_TWO_YEARS);
});

const meta = (source: string, attribute: string, name: string): string | undefined =>
  new RegExp(`<meta ${attribute}="${name}" content="([^"]*)"`).exec(source)?.[1];

const navbar = (source: string): string =>
  source.slice(source.indexOf('<nav id="main-navbar"'), source.indexOf('<main'));

// Runs in the browser, so it stands alone — it cannot call anything defined out here.
function paintedIslands(): number {
  return [...document.querySelectorAll('astro-island')].filter((island) =>
    [...island.children].some((child) => {
      const box = child.getBoundingClientRect();
      return box.width > 0 && box.height > 0;
    }),
  ).length;
}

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
      expect(source, `${href} is the current page in its own navbar`).toMatch(
        new RegExp(`href="${href}"[^>]*aria-current="page"`),
      );
    }
  });

  test('publishes no private record on any of its pages', async ({ request }) => {
    const at = `/${await subject()}/${year()}`;

    for (const { path } of SITE_PAGES) {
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

    expect([...new Set(moving)].sort()).toEqual(SITE_PAGES.map(({ path }) => pageHref(at, path)).sort());
  });

  test('publishes no private record and claims no private work, whatever the report held', async ({ request }) => {
    const source = await (await request.get(await servedPage())).text();
    const islands = serialisedProps(source);

    // An island serialises what it is handed whether it draws it or not, so this is the page source.
    expect(islands.length).toBeGreaterThan(0);
    expect(islands.flatMap(privateRecordsIn)).toEqual([]);
    expect(islands.flatMap((props) => [...props.matchAll(/"(private[A-Z]\w*)"/g)].map(([, key]) => key))).not.toEqual(
      [],
    );
    expect(source).toContain('does not include private work');
  });

  test('would find a private record the page published', () => {
    const bucket = (records: string) => `{"authoredMergeRequests":[0,{"privateMergeRequests":[1,[${records}]]}]}`;

    expect(privateRecordsIn(bucket('[0,{"createdAt":[0,"2026-03-10T06:28:00.000Z"]}]'))).toEqual([
      'privateMergeRequests: 1',
    ]);
    expect(privateRecordsIn(bucket(''))).toEqual([]);
    expect(privateRecordsIn('{"capabilities":[0,{"privateWork":[0,true]}]}')).toEqual([]);
    const node = (marked: string) => `{"graph":[0,{"issues":[1,[[0,{"isPrivate":[0,${marked}]}]]]}]}`;

    expect(privateRecordsIn(node('true'))).toEqual(['isPrivate: 1']);
    expect(privateRecordsIn(node('false'))).toEqual([]);
  });

  test('offers no preview image, there being none yet that would be about its subject', async ({ request }) => {
    const source = await (await request.get(await servedPage())).text();

    // A positive assertion as well as two absences: the card degrades to the one with no picture.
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

  test('sends a differently spelled username to the one spelling the account has', async ({ request }) => {
    const username = await subject();
    const asked = username.toUpperCase();
    const response = await request.get(`/${asked}/${year()}`, { maxRedirects: 0 });

    expect(asked).not.toBe(username);
    expect(response.status()).toBe(302);
    expect(response.headers().location).toBe(`/${username}/${year()}`);
  });

  for (const { of, spelled, at } of [
    { of: 'a username spelled another way', spelled: (username: string) => username.toUpperCase(), at: '/code' },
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

  test('answers for nobody else with a page saying so, rather than with somebody else’s', async ({ request }) => {
    const asked = `not-${await subject()}`;
    const response = await request.get(`/${asked}/${year()}`);
    const source = await response.text();

    expect(response.status()).toBe(404);
    expect(source).toContain(`<title>No GitLab Rebased ${year()} for @${asked}`);
    expect(source).toContain(`@${asked}`);
  });

  test('answers for no other year, an empty page being indistinguishable from a quiet one', async ({ request }) => {
    expect((await request.get(`/${await subject()}/2019`)).status()).toBe(404);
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
  for (const asked of ['last', '25', '2024/and-more']) {
    test(`answers for "${asked}", which is no year, naming none`, async ({ request }) => {
      const { username } = SOMEBODY_WITH_TWO_YEARS;
      const response = await request.get(`/${username}/${asked}`);

      expect(response.status()).toBe(404);
      expect(await response.text()).toContain(`<title>No GitLab Rebased for @${username}`);
    });
  }

  test('is counted under the page it rendered, and under none a path merely names', async ({ request }) => {
    const at = await servedPage();
    const scrape = async () => (await request.get(`http://localhost:${metricsPort()}/metrics`)).text();
    const ROUTE = 'route="/[subject]/[...year]",method="GET"';
    const requests = (status: string, page: string) =>
      `rebased_http_requests_total{${ROUTE},status="${status}",page="${page}"}`;
    const timed = (page: string) => `rebased_http_request_duration_seconds_count{${ROUTE},page="${page}"}`;
    const count = (exposition: string, series: string): number =>
      Number(
        exposition
          .split('\n')
          .find((line) => line.startsWith(`${series} `))
          ?.slice(series.length + 1) ?? 0,
      );
    const before = await scrape();

    expect((await request.get(`${at}/stats`)).status()).toBe(200);
    expect((await request.get(at)).status()).toBe(200);
    expect((await request.get(`${at}/anything`)).status()).toBe(404);

    const after = await scrape();
    const pageLabels = new Set(['', ...SITE_PAGES.map(({ path }) => path || 'story')]);

    for (const series of [
      requests('2xx', 'stats'),
      requests('2xx', 'story'),
      requests('4xx', ''),
      timed('stats'),
      timed('story'),
    ]) {
      expect(count(after, series), series).toBeGreaterThan(count(before, series));
    }
    expect(
      [...after.matchAll(/page="([^"]*)"/g)].map(([, page]) => page).filter((page) => !pageLabels.has(page)),
    ).toEqual([]);
  });

  test('is served as a finished year a shared cache may keep and a reader revalidates', async ({ request }) => {
    const { username, years } = SOMEBODY_WITH_TWO_YEARS;
    const finished = await request.get(`/${username}/${years[0]}`);
    const going = await request.get(await servedPage());

    expect(finished.headers()['cache-control']).toContain('s-maxage=31536000');
    expect(finished.headers()['cache-control']).toContain('max-age=0');
    // The year still being gathered is the one the next run changes under the address.
    expect(year()).toBe(String(new Date().getFullYear()));
    expect(going.headers()['cache-control']).toContain('s-maxage=3600');
  });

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

  test('opens the page a reader clicks to, with the subject still in the address', async ({ page }) => {
    const problems: string[] = [];

    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    await page.goto(`${await servedPage()}/overview`, { waitUntil: 'load' });
    await page.getByRole('link', { name: 'Stats' }).first().click();

    await expect(page).toHaveURL(`${await servedPage()}/stats`);
    await expect.poll(() => page.evaluate(paintedIslands), { timeout: 20_000 }).toBeGreaterThan(0);
    expect(problems, 'browser errors moving between served pages').toEqual([]);
  });

  test('leaves the story for the dashboard under the subject, not for a page beside them', async ({ page }) => {
    const at = await servedPage();

    await page.goto(at, { waitUntil: 'load' });

    const onward = page.locator('main a', { hasText: 'Explore Full Dashboard' });

    await expect(onward).toHaveAttribute('href', pageHref(at, 'overview'));
    expect((await page.request.get(pageHref(at, 'overview'))).status()).toBe(200);
  });

  test('carries a soundtrack the page reaches from the address it is served at', async ({ page }) => {
    await page.goto(`${await servedPage()}/stats`, { waitUntil: 'load' });

    const tracks = await page
      .locator('#soundtrack audio')
      .evaluateAll((elements) => elements.map((element) => (element as HTMLAudioElement).src));

    expect(tracks.length, 'the page carries no soundtrack at all').toBeGreaterThan(0);
    for (const track of tracks) {
      expect((await page.request.get(track)).status(), track).toBe(200);
    }
  });

  test('shows its subject the story, on the screen rather than merely in the document', async ({ page }) => {
    await page.goto(await servedPage(), { waitUntil: 'load' });

    // The story opens on a prompt about sound, which is what stands between a reader and the year.
    await page.getByRole('button', { name: /No thanks/i }).click();

    const opening = page
      .locator('main')
      .getByText(`@${await subject()}`)
      .first();

    await expect(opening).toBeVisible();
    await expect(opening).toBeInViewport();
  });
});

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { readPublishedData } from '~/cli/published_data';
import { openStore, type ReportAddress } from '~/service/serving/store';
import { pageHref, SITE_PAGES } from '~/web/components/sitePages';
import { privateRecordsIn, serialisedProps } from './page_source';
import { aSeededReport, storedAs } from './stored_reports';

/** The subject of the report last loaded, which is the one the assertions below are written about. */
const subject = async (): Promise<string> => (await readPublishedData()).user_info.username;

/** Every report the store holds, which is every one the service has to be able to answer for. */
const held = (): ReportAddress[] => {
  const store = openStore();

  try {
    return store.list();
  } finally {
    store.close();
  }
};

/**
 * The year that report is of. No published file carries it: the run writes it to `.env` beside
 * them, which is where the service reads it too.
 */
const year = (): string => {
  const path = join(dirname(fileURLToPath(import.meta.url)), '..', '.env');
  const found = /^PUBLIC_GITLAB_YEAR=(.*)$/m.exec(readFileSync(path, 'utf8'))?.[1]?.trim();

  if (!found) throw new Error(`${path} has no PUBLIC_GITLAB_YEAR — run \`pnpm fixtures:generate\` first`);
  return found;
};

/** The one report the service can answer for, addressed the way a shared link addresses it. */
const servedPage = async (): Promise<string> => `/${await subject()}/${year()}`;

/**
 * What a reader sees of each page of a report, in the page's own words: the nav says which page
 * this is, and these say what it is a page of. A chart named instead of a sentence is a page whose
 * copy is all in its islands.
 */
const PAGE_READS = [
  { path: '', of: 'GitLabRebasedStory' },
  { path: 'overview', of: 'Discover your contributions' },
  { path: 'stats', of: 'See your merge requests, issues, and epics stats' },
  { path: 'social', of: 'Explore your collaboration network' },
  { path: 'code', of: 'Dive deep into your code contributions' },
  { path: 'impact', of: 'GitLabNetworkGraphFilters' },
];

/**
 * A subject two finished years of whose report the store holds. Written straight into it because no
 * seeded report has a second year, and of years no other spec gathers: one arriving while these run
 * would move which of them is the newest under the assertions below.
 */
const SOMEBODY_WITH_TWO_YEARS = {
  account: 8_100_003,
  username: 'rebased-two-years',
  /** Newest first, which is the order the store answers in and the order a reader is offered. */
  years: [String(new Date().getFullYear() - 1), String(new Date().getFullYear() - 2)],
};

test.beforeAll(() => {
  storedAs(aSeededReport(), SOMEBODY_WITH_TWO_YEARS);
});

const meta = (source: string, attribute: string, name: string): string | undefined =>
  new RegExp(`<meta ${attribute}="${name}" content="([^"]*)"`).exec(source)?.[1];

/**
 * The chrome above a page, which is the half that used to read a report of its own. Read up to the
 * page's own content rather than to a closing tag: the years control is a nav inside the navbar.
 */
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

  // A fork publishes six pages of its owner's year, and a visitor arriving at one of a stranger's
  // followed a link from another: a page the service does not serve is where the site ends.
  test('is every page the fork publishes, each at the subject’s address', async ({ request }) => {
    const at = `/${await subject()}/${year()}`;

    expect(PAGE_READS.map(({ path }) => path)).toEqual(SITE_PAGES.map(({ path }) => path));
    for (const { path, of } of PAGE_READS) {
      const href = pageHref(at, path);
      const response = await request.get(href);
      const source = await response.text();

      expect(response.status(), href).toBe(200);
      expect(source, `${href} is the page it says it is`).toContain(of);
      // The nav says which of the six this is, so a route serving the same view for every path
      // fails here rather than reading as six pages.
      expect(source, `${href} is the current page in its own navbar`).toMatch(
        new RegExp(`href="${href}"[^>]*aria-current="page"`),
      );
    }
  });

  // One report, six pages, and the narrowing is of the report — so a page added to the site is a
  // page whose islands are handed the same narrowed report. Counted per page all the same: the
  // props each hands over are its own.
  test('publishes no private record on any of its pages', async ({ request }) => {
    const at = `/${await subject()}/${year()}`;

    for (const { path } of SITE_PAGES) {
      const href = pageHref(at, path);
      const islands = serialisedProps(await (await request.get(href)).text());

      expect(islands.length, href).toBeGreaterThan(0);
      expect(islands.flatMap(privateRecordsIn), href).toEqual([]);
    }
  });

  // Every link on a served page is under the subject and the year it is of, so a reader moving
  // between the pages of a stranger's report stays in it: a link that lost either half lands on
  // the story of whoever the service was built for, or on a year nothing is stored of.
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
    // The bucket is in the props and empty, rather than the whole reading being absent: this page
    // hands over both buckets of four families, and an absence check would pass a page with none.
    expect(islands.flatMap((props) => [...props.matchAll(/"(private[A-Z]\w*)"/g)].map(([, key]) => key))).not.toEqual([]); // prettier-ignore
    expect(source).toContain('does not include private work');
  });

  // The rule above is an absence check, so a detector that matches nothing is green forever. The
  // leak it has to find is an entry per private record carrying no flag that says so, which is
  // what a projection of the private bucket looks like once it reaches the page — and, in the
  // network graph, a node in the one array both buckets are written into, marked rather than sorted.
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

  // The one preview image is drawn at build time with the build's own subject and year in the
  // picture, so a served page offers none rather than one naming the wrong person. #185 renders one.
  test('offers no preview image, there being none yet that would be about its subject', async ({ request }) => {
    const source = await (await request.get(await servedPage())).text();

    // A positive assertion as well as two absences: the card degrades to the one with no picture.
    expect(meta(source, 'name', 'twitter:card')).toBe('summary');
    expect(meta(source, 'property', 'og:image')).toBeUndefined();
    expect(meta(source, 'name', 'twitter:image')).toBeUndefined();
  });

  // The chrome around a page is where the fork owner's name and face would appear on a stranger's:
  // everything in it — the subject, the year, the instance, the hour it was gathered — a fork build
  // is told and a service is not. Read of somebody the build was never about, so a page rendering
  // what it was built with names the wrong person here rather than the right one by accident.
  test('names the person its report is about, and not the person the service was built for', async ({ request }) => {
    const { username, years } = SOMEBODY_WITH_TWO_YEARS;
    const [held] = years;
    const built = await subject();
    const source = await (await request.get(`/${username}/${held}/social`)).text();

    expect(built).not.toBe(username);
    expect(source).toContain(`<title>GitLab Rebased ${held} - @${username}`);
    // The navbar's profile rather than anywhere on the page: it is the half that used to read a
    // report of its own, whoever the page was about.
    expect(navbar(source)).toContain(`@${username}`);
    expect(navbar(source)).toContain(`GitLab Rebased`);
    expect(navbar(source)).toContain(held);
    expect(source).not.toContain(`@${built}`);
    // And so is the person every island on the page keys its links on, which is the figure a
    // build inlines: an island told the wrong one links a stranger's page to somebody else's work.
    const keyedOn = serialisedProps(source).flatMap((props) =>
      [...props.matchAll(/"currentUser":\[0,"([^"]*)"/g)].map(([, named]) => named),
    );

    expect(keyedOn.length).toBeGreaterThan(0);
    expect([...new Set(keyedOn)]).toEqual([username]);
  });

  // GitLab resolves a username in any case, so every spelling is the same person's page — and one
  // page wants one address, or everything counted against it is counted twice.
  test('sends a differently spelled username to the one spelling the account has', async ({ request }) => {
    const username = await subject();
    const asked = username.toUpperCase();
    const response = await request.get(`/${asked}/${year()}`, { maxRedirects: 0 });

    expect(asked).not.toBe(username);
    expect(response.status()).toBe(302);
    expect(response.headers().location).toBe(`/${username}/${year()}`);
  });

  // The page a reader was on rather than the story of a year they were not reading: a redirect
  // that dropped the page is a link shared to one page of a report opening another. A path ending
  // in a separator is the same page by a second address, and answered the same way.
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

  // One report on a disk was one subject and one year. A store is what makes the address mean
  // something: the subject in the path picks the report, rather than confirming the only one there is.
  test('answers for every report the store holds, of more than one subject and more than one year', async ({
    request,
  }) => {
    const reports = held();

    // A fixture id is a hash of the username, so two colliding is two subjects the store holds as
    // one. Counted against the names rather than against the rows: a subject with a report of two
    // years is two rows and one person, which is what a gather run here of another year leaves.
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

  // Most of what arrives names nobody the store holds, so the miss is an answer the service owes a
  // person rather than a fault it reports to nobody.
  test('answers for nobody else with a page saying so, rather than with somebody else’s', async ({ request }) => {
    const asked = `not-${await subject()}`;
    const response = await request.get(`/${asked}/${year()}`);
    const source = await response.text();

    expect(response.status()).toBe(404);
    expect(source).toContain(`<title>No GitLab Rebased ${year()} for @${asked}`);
    expect(source).toContain(`@${asked}`);
  });

  // Served under another year the page is complete, well-formed and empty, because every island
  // filters its records by the year it was handed. A 404 is what tells that from a quiet year.
  test('answers for no other year, an empty page being indistinguishable from a quiet one', async ({ request }) => {
    expect((await request.get(`/${await subject()}/2019`)).status()).toBe(404);
  });

  // A link is shared without the year as readily as with it, and the person is the half of the
  // address a reader knows. Sent on rather than answered, so one page keeps one address.
  test('sends an address carrying only a person to the newest year it holds of them', async ({ request }) => {
    const { username, years } = SOMEBODY_WITH_TWO_YEARS;
    const response = await request.get(`/${username}`, { maxRedirects: 0 });

    expect(response.status()).toBe(302);
    expect(response.headers().location).toBe(`/${username}/${years[0]}`);
  });

  // Nobody knows which years a service holds of somebody before it says so, and the year is the
  // half of the address a shared link can be missing.
  test('offers every year it holds of a subject, from the year one of them is being read', async ({ request }) => {
    const { username, years } = SOMEBODY_WITH_TWO_YEARS;
    const [newest, older] = years;
    const source = await (await request.get(`/${username}/${older}`)).text();

    // In the first response rather than after hydration: these are links, and a reader who cannot
    // run the islands can still move between years.
    for (const held of years) {
      expect(source, `a link to ${held}`).toContain(`href="/${username}/${held}"`);
    }
    expect(source).toContain(`<title>GitLab Rebased ${older} - @${username}`);
    expect(await (await request.get(`/${username}/${newest}`)).text()).toContain(
      `<title>GitLab Rebased ${newest} - @${username}`,
    );
  });

  // The control is in the navbar, which every page of a report has: a reader switching year from
  // one of them is reading the same page of another year, not sent back to the story of it.
  test('offers those years as the page of them a reader is on', async ({ request }) => {
    const { username, years } = SOMEBODY_WITH_TWO_YEARS;
    const [newest, older] = years;
    const source = await (await request.get(`/${username}/${older}/stats`)).text();

    expect(navbar(source)).toContain(`href="/${username}/${newest}/stats"`);
    expect(navbar(source)).toContain(`href="/${username}/${older}/stats"`);
  });

  // A year with no report is still a page about somebody, and the years they do have are what
  // makes the miss an answer rather than a dead end.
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

    // An island that throws never settles, so a painted child is what says it rendered. Both
    // dimensions on one child: something 600 wide and 0 high covers no area.
    await expect.poll(() => page.evaluate(paintedIslands), { timeout: 20_000 }).toBeGreaterThan(0);
    expect(problems, 'browser errors on the served page').toEqual([]);
  });

  // The navbar is the chrome a reader moves by, and a link in it is only as good as the page it
  // opens: the islands of the page it lands on are the fork's, and they hydrate here or nowhere.
  test('opens the page a reader clicks to, with the subject still in the address', async ({ page }) => {
    const problems: string[] = [];

    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    await page.goto(`${await servedPage()}/overview`, { waitUntil: 'load' });
    await page.getByRole('link', { name: 'Stats' }).first().click();

    await expect(page).toHaveURL(`${await servedPage()}/stats`);
    await expect.poll(() => page.evaluate(paintedIslands), { timeout: 20_000 }).toBeGreaterThan(0);
    expect(problems, 'browser errors moving between served pages').toEqual([]);
  });

  // The rule above counts islands that cover area, which a slideshow laid out past the edge of the
  // world does: every slide present, correctly sized, and 16 million pixels to the right. A page
  // can be well-formed, error-free and blank, so this asks the one thing a reader would — whether
  // the story says whose year it is, where they could see it.
  test('shows its subject the story, on the screen rather than merely in the document', async ({ page }) => {
    await page.goto(await servedPage(), { waitUntil: 'load' });

    // The story opens on a prompt about sound, which is what stands between a reader and the year.
    await page.getByRole('button', { name: /No thanks/i }).click();

    // Inside the story rather than anywhere on the page: the navbar names the subject too, in a
    // profile that is closed until a reader opens it.
    const opening = page
      .locator('main')
      .getByText(`@${await subject()}`)
      .first();

    await expect(opening).toBeVisible();
    await expect(opening).toBeInViewport();
  });
});

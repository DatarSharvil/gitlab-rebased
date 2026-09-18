import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { readPublishedData } from '~/cli/published_data';
import { openStore, type ReportAddress } from '~/service/serving/store';
import { privateRecordsIn, serialisedProps } from './page_source';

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

const meta = (source: string, attribute: string, name: string): string | undefined =>
  new RegExp(`<meta ${attribute}="${name}" content="([^"]*)"`).exec(source)?.[1];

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

  // The rule above counts islands that cover area, which a slideshow laid out past the edge of the
  // world does: every slide present, correctly sized, and 16 million pixels to the right. A page
  // can be well-formed, error-free and blank, so this asks the one thing a reader would — whether
  // the story says whose year it is, where they could see it.
  test('shows its subject the story, on the screen rather than merely in the document', async ({ page }) => {
    await page.goto(await servedPage(), { waitUntil: 'load' });

    // The story opens on a prompt about sound, which is what stands between a reader and the year.
    await page.getByRole('button', { name: /No thanks/i }).click();

    const opening = page.getByText(`@${await subject()}`).first();

    await expect(opening).toBeVisible();
    await expect(opening).toBeInViewport();
  });
});

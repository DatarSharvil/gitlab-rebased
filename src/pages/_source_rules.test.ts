import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PUBLISHED_FILES } from '../node/published_data';

// A page's islands are `client:only`, so their props are serialised into the HTML it publishes. A
// page that takes a record family out of the published data has the whole family to hand over —
// every field of every record, private ones included, whether an island renders one or not. A page
// that takes a projection instead can hand over only what it selected. This counts the pages still
// taking a family rather than judging a new one, so a page that starts taking one fails here and
// gets ruled on in review.
// Named with a leading underscore because Astro routes every other file in this directory, and a
// test file it tried to render would fail the build.
const PAGES = dirname(fileURLToPath(import.meta.url));

/**
 * The published files a page may read whole: the capabilities each island is gated on, the reader's
 * own details, and the network graph, whose slices the ETL already narrowed. None is a record
 * family — none arrives in a public and a private bucket — so none has a private half to leave
 * behind.
 */
const READ_WHOLE = ['run_capabilities', 'user_info', 'user_details', 'network_graph'];

const RECORD_FAMILIES = PUBLISHED_FILES.filter((file) => !READ_WHOLE.includes(file));

const FAMILY = new RegExp(String.raw`\b(?:${RECORD_FAMILIES.join('|')})\b`, 'g');

/**
 * The fenced block at the top of a page, which is where it reads its data and decides what each
 * island is handed. The body below names only what the frontmatter bound, so a family absent here
 * cannot be passed down there.
 */
const frontmatter = (source: string): string => /^---\r?\n([\s\S]*?)\r?\n---/.exec(source)?.[1] ?? '';

const familiesTaken = (source: string): string[] => [...frontmatter(source).matchAll(FAMILY)].map(([family]) => family);

const pages = (): string[] => readdirSync(PAGES).filter((entry) => entry.endsWith('.astro'));

const tally = (): Record<string, number> =>
  Object.fromEntries(
    pages()
      .map((page) => [page, familiesTaken(readFileSync(join(PAGES, page), 'utf8')).length] as const)
      .filter(([, found]) => found > 0)
      .sort(),
  );

describe('the pages', () => {
  it('take a record family only where an island still needs one whole', () => {
    expect(tally()).toEqual({
      // The three families `GitLabCIStats` reads pipeline figures off, private records included.
      // Narrowing it is gitlab-org/gitlab-rebased#103.
      'code.astro': 3,
      // Deliberate, and not an entry waiting to be cleared: the story's figures reach most of what
      // a record carries, as `src/utils/storyFigures.ts` documents at its `StorySources`.
      'index.astro': 4,
      // Five families across six islands, all of them reading private work.
      // gitlab-org/gitlab-rebased#103 and #104.
      'stats.astro': 5,
    });
  });

  it('are the six this rule read', () => {
    expect(pages().sort()).toEqual(['code.astro', 'impact.astro', 'index.astro', 'overview.astro', 'social.astro', 'stats.astro']); // prettier-ignore
  });

  // The rule above would pass on a detector that matches nothing, and the tally it expects names
  // three pages rather than none. Assembled from the module's own list, or these samples are the
  // spellings they stand for.
  const page = (frontmatterBody: string, body = '') => `---\n${frontmatterBody}\n---\n\n${body}\n`;

  it.each(RECORD_FAMILIES)('finds %s taken out of the reader', (family) => {
    expect(familiesTaken(page(`const { ${family}: records } = await readPublishedData();`))).toHaveLength(1);
  });

  it.each([
    ['two taken bare', page('const { issues, epics } = await readPublishedData();'), 2],
    ['one taken off a bound reader', page('const published = await readPublishedData();\nconst mrs = published.issues;'), 1], // prettier-ignore
    ['the files a page may read whole', page('const { run_capabilities: capabilities, user_details: d } = await readPublishedData();'), 0], // prettier-ignore
    ['a graph slice, which is not a family', page('const { network_graph: g } = await readPublishedData();', '<G issues={g.issues} epics={g.epics} />'), 0], // prettier-ignore
    ['a family named in prose below the fence', page('const x = 1;', '<p>See your merge requests, issues, and epics stats.</p>'), 0], // prettier-ignore
    ['what replaced them', page("import { socialNetworkSources } from '../utils/socialSources';\nconst network = socialNetworkSources(await readPublishedData());"), 0], // prettier-ignore
  ])('finds %s %i times', (_case, source, expected) => {
    expect(familiesTaken(source)).toHaveLength(expected);
  });
});

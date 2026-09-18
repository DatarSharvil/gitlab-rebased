import { describe, expect, it } from 'vitest';
import { PUBLISHED_FILES } from '~/cli/published_data';
import { sourcesOf } from './tree';

// A page's islands are `client:only`, so their props are serialised into the HTML it publishes. A
// page that takes a record family out of the published data has the whole family to hand over —
// every field of every record, private ones included, whether an island renders one or not. A page
// that takes a projection instead can hand over only what it selected. This counts the pages still
// taking a family rather than judging a new one, so a page that starts taking one fails here and
// gets ruled on in review.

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

/**
 * How an Astro file comes by a report: off the disk the fork build read, off the store a route
 * serves from, or handed one by the page whose body it is.
 */
const A_READER = /\b(?:readPublishedData|reportFor)\b|\bconst\s*\{[^}]*\breport\b[^}]*\}\s*=\s*Astro\.props/;

// Every Astro file that comes by a report, not the pages alone: a view hands the islands of one
// page whatever it took, and a service route publishes one page all by itself.
const pages = () => sourcesOf('browser').filter(({ name, source }) => name.endsWith('.astro') && A_READER.test(source));

const tally = (): Record<string, number> =>
  Object.fromEntries(
    pages()
      .map(({ name, source }) => [name, familiesTaken(source).length] as const)
      .filter(([, found]) => found > 0),
  );

describe('the pages', () => {
  it('take no record family at all, every island having a projection to be handed instead', () => {
    expect(tally()).toEqual({});
  });

  // The service's route, the six pages the fork publishes, and the view each of them is the body
  // of — which is the half that hands an island anything.
  it('are the thirteen this rule read', () => {
    expect(pages().map(({ name }) => name)).toEqual([
      'src/service/pages/[subject]/[...year].astro',
      'src/web/code/CodeView.astro',
      'src/web/impact/ImpactView.astro',
      'src/web/index/StoryView.astro',
      'src/web/overview/OverviewView.astro',
      ...['code', 'impact', 'index', 'overview', 'social', 'stats'].map((page) => `src/web/pages/${page}.astro`),
      'src/web/social/SocialView.astro',
      'src/web/stats/StatsView.astro',
    ]);
  });

  // The rule above expects an empty tally, so a detector that matches nothing is green forever.
  // Assembled from the module's own list, or these samples are the spellings they stand for.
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
    ['one taken off the report a view was handed', page('const { report } = Astro.props;\nconst { issues } = report;'), 1], // prettier-ignore
    ['what replaced them', page("import { socialNetworkSources } from '../projections/socialSources';\nconst network = socialNetworkSources(await readPublishedData());"), 0], // prettier-ignore
  ])('finds %s %i times', (_case, source, expected) => {
    expect(familiesTaken(source)).toHaveLength(expected);
  });
});

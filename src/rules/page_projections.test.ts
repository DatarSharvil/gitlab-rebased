import { describe, expect, it } from 'vitest';
import { PUBLISHED_FILES } from '~/cli/published_data';
import { sourcesOf } from './tree';

const READ_WHOLE = ['run_capabilities', 'user_info', 'user_details', 'network_graph'];

const RECORD_FAMILIES = PUBLISHED_FILES.filter((file) => !READ_WHOLE.includes(file));

const FAMILY = new RegExp(String.raw`\b(?:${RECORD_FAMILIES.join('|')})\b`, 'g');

const frontmatter = (source: string): string => /^---\r?\n([\s\S]*?)\r?\n---/.exec(source)?.[1] ?? '';

const familiesTaken = (source: string): string[] => [...frontmatter(source).matchAll(FAMILY)].map(([family]) => family);

const A_READER = /\b(?:readPublishedData|reportFor)\b|\bconst\s*\{[^}]*\breport\b[^}]*\}\s*=\s*Astro\.props/;

const pages = () => sourcesOf('browser').filter(({ name, source }) => name.endsWith('.astro') && A_READER.test(source));

const tally = (): Record<string, number> =>
  Object.fromEntries(
    pages()
      .map(({ name, source }) => [name, familiesTaken(source).length] as const)
      .filter(([, found]) => found > 0),
  );

describe('the pages', () => {
  it('take no record family at all, every island having a projection to be handed instead', () => {
    expect(
      tally(),
      'an island\u2019s props are serialised into the HTML, so a page holding a whole record family publishes every field of every record, private ones included, whether an island renders one or not.', // prettier-ignore
    ).toEqual({});
  });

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

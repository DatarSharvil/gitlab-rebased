import { dirname } from 'node:path/posix';
import { describe, expect, it } from 'vitest';
import { type SourceFile, sourcesOf } from './tree';

// `src/web/projections/population.ts` owns the combination of a record family's two buckets. These
// rules close the routes back out of it that the components took before: reading a public bucket
// off a family, spreading a private one into an array, and binding a control that merges nothing.
// Each counts the sites that exist rather than judging a new one, so an addition fails here and
// gets ruled on in review.
//
// `projections/` is the one directory left out, because naming a bucket is what the modules in it
// are for: a projection selects the fields a page publishes, and reaches both buckets to do it. The
// exemption is wider than the module it replaces, and what it hands the widened part to is
// `CODEOWNERS`, where the directory is the one path under `[Data handling]` for the web app.
const PROJECTIONS = 'src/web/projections';

const sources = (): SourceFile[] => sourcesOf('browser').filter(({ name }) => dirname(name) !== PROJECTIONS);

const tally = (pattern: RegExp): Record<string, number> =>
  Object.fromEntries(
    sources()
      .map(({ name, source }) => [name, [...source.matchAll(pattern)].length] as const)
      .filter(([, found]) => found > 0),
  );

// A bucket read off a family, as against `['publicIssues'][number]` in a type position, which names
// the schema rather than the records.
const PUBLIC_BUCKET = /\.public(MergeRequests|Issues|Epics)\b/g;
const PRIVATE_SPREAD = /\.\.\.[^,;)\]]*\.private(MergeRequests|Issues|Epics)\b/g;

// A username that is not a person's, named as a literal or matched as a pattern.
// `src/web/figures/people.ts` owns the answer, so it is the one file that may name one.
const NAMES_A_NON_PERSON = /'(gitlab-bot|ghost1|unknown)'|project_\\d\+_bot/g;

const declares = (source: string) => /\bconst includePrivate = ref\(/.test(source);
const binds = (source: string) => source.includes('v-model="includePrivate"');
// A call, with or without the type arguments a union of two families has to spell out.
const merges = (source: string) => /\bpopulation\s*[(<]/.test(source);
// The notice `CapabilityNotice` renders for the one capability no probe answers.
const standsIn = (source: string) => source.includes('capability="privateWork"');

const componentsWhere = (holds: (source: string) => boolean): string[] =>
  sources()
    .filter(({ source }) => holds(source))
    .map(({ name }) => name);

describe('browser-facing source', () => {
  it('takes the public bucket from `itemised`, so nothing reaches past the module for one', () => {
    expect(tally(PUBLIC_BUCKET)).toEqual({});
  });

  it('leaves the merge to `population`, so a private record is never spread in by hand', () => {
    expect(tally(PRIVATE_SPREAD)).toEqual({});
  });

  it('binds every include-private control it declares, so no unreachable branch survives', () => {
    expect(componentsWhere((source) => declares(source) && !binds(source))).toEqual([]);
  });

  // The defect behind this one: a component bound the control, merged the private bucket in, and
  // dropped every record of it further down, so the control moved no figure the reader could see.
  // A file that never calls `population` has no such records to offer, whatever its control says.
  it('gives every include-private control it binds a population to include them in', () => {
    expect(componentsWhere((source) => binds(source) && !merges(source))).toEqual([]);
  });

  // Every one of these controls is already hidden when the private bucket is empty, and a run that
  // could not gather private work empties it. So the reader meets a page with no control, which
  // reads as "there is no private work to include". The capability record is the only thing that
  // tells the two apart, so a component binding the control also stands the notice where it was.
  it('stands the notice where an include-private control it binds would be, but cannot be', () => {
    expect(componentsWhere((source) => binds(source) && !standsIn(source))).toEqual([]);
  });

  it('read every include-private control there is to say so', () => {
    expect(componentsWhere(binds).length).toBeGreaterThan(5);
  });

  it('leaves the person test to `people`, so no island answers it for itself', () => {
    expect(Object.keys(tally(NAMES_A_NON_PERSON))).toEqual(['src/web/figures/people.ts']);
  });

  it('read the whole web app to say so, the figure modules included and the projections not', () => {
    const read = sources().map(({ name }) => name);

    expect(read.length).toBeGreaterThan(50);
    expect(read).toContain('src/web/index/storyFigures.ts');
    expect(read).toContain('src/web/figures/people.ts');
    expect(read).not.toContain('src/web/projections/population.ts');
    expect(read).not.toContain('src/web/projections/insightSources.ts');
  });

  // Three of the four rules above pass on an empty tally, so a detector that matches nothing is
  // green forever. These are the four spellings the components used, and what replaced them.
  it.each([
    ['a public bucket read', PUBLIC_BUCKET, 'const mrs = stats.publicMergeRequests;', 1],
    ['a gated merge', PUBLIC_BUCKET, 'includePrivate ? [...s.publicIssues, ...s.privateIssues] : s.publicIssues', 2],
    ['a count addition', PUBLIC_BUCKET, 'props.epics.publicEpics.length + props.epics.privateEpics.length', 1],
    ['a schema type', PUBLIC_BUCKET, "type MR = z.infer<typeof schema>['publicMergeRequests'][number];", 0],
    ['what replaced them', PUBLIC_BUCKET, 'const mrs = itemised(stats);', 0],
  ])('finds %s %i times', (_case, pattern, line, expected) => {
    expect([...line.matchAll(pattern)]).toHaveLength(expected);
  });

  // The four rules the islands and the story held, which is what this one has to keep finding.
  it.each([
    ['a bot named inline', "if (reviewer !== props.username && reviewer !== 'gitlab-bot') {", 1],
    ['a bot and a placeholder behind two helpers', "username === 'gitlab-bot';\nusername === 'unknown';", 2],
    ['a pattern and a ghost', String.raw`/project_\d+_bot/.test(username) || username === 'ghost1'`, 2],
    ['a bot held as a constant', "const BOT_USERNAME = 'gitlab-bot';", 1],
    ['a name that merely reads like one', 'const bots = await robotics.all();', 0],
  ])('finds %s %i times', (_case, line, expected) => {
    expect([...line.matchAll(NAMES_A_NON_PERSON)]).toHaveLength(expected);
  });

  it.each([
    ['a spread private bucket', '[...publicMRs, ...stats.privateMergeRequests]', 1],
    ['one spread through a filter', '[...rows, ...props.issues.privateIssues.filter(keep)]', 1],
    ['a private bucket counted', 'props.issues.privateIssues.length > 0', 0],
    ['what replaced them', 'population(stats)', 0],
  ])('finds %s %i times', (_case, line, expected) => {
    expect([...line.matchAll(PRIVATE_SPREAD)]).toHaveLength(expected);
  });
});

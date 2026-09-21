import { dirname } from 'node:path/posix';
import { describe, expect, it } from 'vitest';
import { type SourceFile, sourcesOf } from './tree';

const PROJECTIONS = 'src/web/projections';

const sources = (): SourceFile[] => sourcesOf('browser').filter(({ name }) => dirname(name) !== PROJECTIONS);

const tally = (pattern: RegExp): Record<string, number> =>
  Object.fromEntries(
    sources()
      .map(({ name, source }) => [name, [...source.matchAll(pattern)].length] as const)
      .filter(([, found]) => found > 0),
  );

const PUBLIC_BUCKET = /\.public(MergeRequests|Issues|Epics)\b/g;
const PRIVATE_SPREAD = /\.\.\.[^,;)\]]*\.private(MergeRequests|Issues|Epics)\b/g;

const NAMES_A_NON_PERSON = /'(gitlab-bot|ghost1|unknown)'|project_\\d\+_bot/g;

const SHOWING = 'src/web/components/composables/useShowing.ts';

const declares = (source: string) => /\bconst includePrivate = ref\(/.test(source);
const binds = (source: string) => source.includes('v-model="includePrivate"');
const asks = (source: string) => /\buseShowing\s*\(/.test(source);
const decides = (source: string) => /\.offered\s*\(|\bwithheld\s*\(/.test(source);
// The notice `CapabilityNotice` renders for the one capability no probe answers.
const standsIn = (source: string) => source.includes('capability="privateWork"');

const componentsWhere = (holds: (source: string) => boolean): string[] =>
  sources()
    .filter(({ source }) => holds(source))
    .map(({ name }) => name);

describe('browser-facing source', () => {
  it('takes the public bucket from `itemised`, so nothing reaches past the module for one', () => {
    expect(sources().length).toBeGreaterThan(50);
    expect(
      tally(PUBLIC_BUCKET),
      'the public bucket is the only bucket content may be read from, and `itemised` is where that is decided: reaching past it is how a private record reaches a page.',
    ).toEqual({});
  });

  it('leaves the merge to `population`, so a private record is never spread in by hand', () => {
    expect(
      tally(PRIVATE_SPREAD),
      'a control that merges nothing moves no figure a reader can see: bind one and the population it includes them in comes from `population`.',
    ).toEqual({});
  });

  it("declares the reader's choice once, in the showing that answers it", () => {
    expect(
      componentsWhere(declares),
      'two islands holding the choice are two places the records shown and the control offered can disagree: take both off `useShowing`.',
    ).toEqual([SHOWING]);
  });

  it('takes every include-private control it binds to the showing that answers it', () => {
    expect(
      componentsWhere((source) => binds(source) && !asks(source)),
      'a control bound to anything but a showing moves whatever its island remembers to apply it to: call `useShowing` and read the records off it.',
    ).toEqual([]);
  });

  it('decides whether to offer every include-private control it binds', () => {
    expect(
      componentsWhere((source) => binds(source) && !decides(source)),
      'a control offered where nothing is withheld moves no figure a reader can see: ask `offered` or count with `withheld` before rendering one.',
    ).toEqual([]);
  });

  it('stands the notice where an include-private control it binds would be, but cannot be', () => {
    expect(componentsWhere((source) => binds(source) && !standsIn(source))).toEqual([]);
  });

  it('leaves the person test to `people`, so no island answers it for itself', () => {
    expect(Object.keys(tally(NAMES_A_NON_PERSON))).toEqual(['src/web/figures/people.ts']);
  });

  it.each([
    ['a public bucket read', PUBLIC_BUCKET, 'const mrs = stats.publicMergeRequests;', 1],
    ['a gated merge', PUBLIC_BUCKET, 'includePrivate ? [...s.publicIssues, ...s.privateIssues] : s.publicIssues', 2],
    ['a count addition', PUBLIC_BUCKET, 'props.epics.publicEpics.length + props.epics.privateEpics.length', 1],
    ['a schema type', PUBLIC_BUCKET, "type MR = z.infer<typeof schema>['publicMergeRequests'][number];", 0],
    ['what replaced them', PUBLIC_BUCKET, 'const mrs = itemised(stats);', 0],
  ])('finds %s %i times', (_case, pattern, line, expected) => {
    expect([...line.matchAll(pattern)]).toHaveLength(expected);
  });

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

import { loadCsf } from 'storybook/internal/csf-tools';
import { describe, expect, it } from 'vitest';
import { LIVE } from '~/web/testing/visualShots';
import { filesOf } from './tree';

const LEVEL_STORIES = /^src\/web\/index\/levels\/.*\.stories\.ts$/;
const STORYBOOK = /from '@storybook\//;
const A_STORY_FILE = /\.stories\.ts$/;
const SETS_TAGS = /\btags\b/;
const AN_EXPORT = /^export const (\w+)\b[^=]*=([\s\S]*?);$/gm;
const PLAYS_LIVE = /'playable'|opening\('boot'/;

const META = "const meta = { title: 'Levels/Boot' };\nexport default meta;\n";

interface Indexed {
  readonly story: string;
  readonly live: boolean;
  readonly tagged: boolean;
}

const indexed = (name: string, source: string): Indexed[] => {
  const declared = new Map([...source.matchAll(AN_EXPORT)].map(([, story = '', body = '']) => [story, body]));
  const csf = (() => {
    try {
      return loadCsf(source, { makeTitle: (title) => title ?? name, fileName: name }).parse();
    } catch (error) {
      throw new Error(`Storybook's indexer cannot read ${name}: ${(error as Error).message}. Write tags as a literal array of strings, such as tags: ['${LIVE}'].`); // biome-ignore format: one message a line
    }
  })();

  return csf.indexInputs.map(({ exportName, tags = [] }) => ({
    story: `${name} ${exportName}`,
    live: PLAYS_LIVE.test(declared.get(exportName) ?? ''),
    tagged: tags.includes(LIVE),
  }));
};

const mistagged = (stories: readonly Indexed[]) => stories.filter(({ live, tagged }) => live !== tagged).map(({ story }) => story); // biome-ignore format: one function a line

const levelStories = () => filesOf('web').filter(({ name }) => LEVEL_STORIES.test(name));

describe('a level story that plays live', () => {
  it(`is tagged '${LIVE}' in Storybook's index, and no other level story is`, () => {
    const stories = levelStories().flatMap(({ name, source }) => indexed(name, source));

    expect(stories.filter(({ live }) => live).length).toBeGreaterThan(10);
    expect(
      mistagged(stories),
      `visual:compare skips only what Storybook's index tags '${LIVE}', and a live story never holds still: write tags: ['${LIVE}'] on each story that plays a level or opens a run on Boot, on the story itself, and on no other. A tag spread in from a helper never reaches the index.`,
    ).toEqual([]);
  });

  it('is never tagged by a Storybook helper beside the stories', () => {
    const helpers = [...filesOf('web'), ...filesOf('service')].filter(({ name, source }) => STORYBOOK.test(source) && !A_STORY_FILE.test(name)); // biome-ignore format: one filter a line

    expect(helpers.length).toBeGreaterThan(0);
    expect(
      helpers.filter(({ source }) => SETS_TAGS.test(source)).map(({ name }) => name),
      "Storybook reads tags only from a literal array on the story or its meta, so a tag a helper sets never reaches the index. Write tags: ['…'] on the story itself.",
    ).toEqual([]);
  });

  it.each([
    ['a playable story tagged on itself', `${META}export const Playable = { ...levelStory(F, 'playable'), tags: ['live'] };`, []], // biome-ignore format: one case a line
    ['a run opening on Boot tagged on itself', `${META}export const Run = { ...opening('boot'), tags: ['live'] };`, []], // biome-ignore format: one case a line
    ['a story that holds still, untagged', `${META}export const Arrival = levelStory(F, 'arrival');`, []],
    ['a playable story tagged by a spread', `${META}export const Playable = { ...levelStory(F, 'playable'), ...{ tags: ['live'] } };`, ['Boot.stories.ts Playable']], // biome-ignore format: one case a line
    ['a playable story left untagged', `${META}export const Playable = levelStory(F, 'playable');`, ['Boot.stories.ts Playable']], // biome-ignore format: one case a line
    ['a still story tagged live', `${META}export const LevelCard = { ...opening('card'), tags: ['live'] };`, ['Boot.stories.ts LevelCard']], // biome-ignore format: one case a line
  ])('reads %s', (_case, source, expected) => {
    expect(mistagged(indexed('Boot.stories.ts', source))).toEqual(expected);
  });

  it('names the story file when Storybook cannot read its tags', () => {
    expect(() => indexed('Boot.stories.ts', `${META}export const Playable = { tags: [LIVE] };`)).toThrow(/Boot\.stories\.ts/); // biome-ignore format: one assertion a line
  });
});

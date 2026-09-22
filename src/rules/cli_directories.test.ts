import { describe, expect, it } from 'vitest';
import { directoriesIn, sourcesOf } from './tree';

const CLI = 'src/cli';

/** The run's own parts, named for what they do rather than for a record set a run gathers. */
const MACHINERY = [
  `${CLI}/fixtures`,
  `${CLI}/interface_map`,
  `${CLI}/projects`,
  `${CLI}/publishability`,
  `${CLI}/reference`,
  `${CLI}/run`,
  `${CLI}/testing`,
];

/** What gathers one record set. Which set is `declarations.test.ts`'s, off the declaration rather than the text. */
const A_PROCESSOR = /\/[a-z_]+_etl\.ts$/;

const directoryOf = (name: string): string => name.slice(0, name.lastIndexOf('/'));

const gathering = (): string[] =>
  [...new Set(sourcesOf('cli').filter(({ name }) => A_PROCESSOR.test(name)).map(({ name }) => directoryOf(name)))].sort(); // biome-ignore format: one step a line

describe('the directories of the CLI', () => {
  it('is a record kind a run gathers, or one of the run’s own parts and named in this rule', () => {
    expect(directoriesIn(CLI).length).toBeGreaterThan(10);
    expect(
      directoriesIn(CLI),
      'a directory here holds the processor for one record kind; anything else is a part of the run and belongs on this rule’s list.',
    ).toEqual([...gathering(), ...MACHINERY].sort());
  });

  it('gathers nothing from the run’s own parts, so no record kind is gathered where nothing is named for it', () => {
    expect(gathering().length).toBeGreaterThan(5);
    expect(gathering().filter((directory) => MACHINERY.includes(directory))).toEqual([]);
  });

  it.each([
    ['a processor', 'src/cli/issues/issue_etl.ts', true],
    ['one whose kind is two words', 'src/cli/network_graph/network_graph_etl.ts', true],
    ['the base class it extends', 'src/cli/run/etl_processor.ts', false],
    ['the run that drives them', 'src/cli/run/etl.ts', false],
    ['a fetch module beside one', 'src/cli/issues/issue_fetch.ts', false],
    ['a module merely ending in the letters', 'src/cli/run/kettle.ts', false],
  ])('reads %s as a processor: %s', (_case, name, expected) => {
    expect(A_PROCESSOR.test(name)).toBe(expected);
  });
});

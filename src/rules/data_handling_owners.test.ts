import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT, sourcesOf } from './tree';

const A_SECTION = /^\[([^\]]+)]/;
/** The rule before the first section, which owns whatever no section claims. It names no path. */
const CATCH_ALL = '*';

const DATA_HANDLING = 'Data handling';

/** The paths each section of `CODEOWNERS` grants review of, its owners and its comments dropped. */
const listedBySection = (): Map<string, string[]> => {
  const sections = new Map<string, string[]>();
  let current: string[] = [];
  sections.set('', current);

  for (const line of readFileSync(join(ROOT, 'CODEOWNERS'), 'utf8').split('\n')) {
    const rule = line.trim();
    const heading = A_SECTION.exec(rule);

    if (heading) {
      current = [];
      sections.set(heading[1], current);
    } else if (rule !== '' && !rule.startsWith('#')) {
      current.push(rule.split(/\s+/)[0]);
    }
  }

  return sections;
};

/** Whether a listed path covers a file. A directory covers everything under it, a file only itself. */
const covers = (listed: string, name: string): boolean => {
  const path = listed.replace(/^\//, '');

  return path.endsWith('/') ? name.startsWith(path) : path === name;
};

const FILESYSTEM = /['"](?:node:)?fs(?:\/promises)?['"]/;
const A_WRITE = /\b(?:appendFile|copyFile|cp|createWriteStream|mkdir|mkdtemp|rename|writeFile)(?:Sync)?\s*\(/;

const A_PROCESSOR = /\b(?:class|extends)\s+\w*ETLProcessor\b/;

const writesToDisk = (source: string): boolean =>
  (FILESYSTEM.test(source) && A_WRITE.test(source)) || A_PROCESSOR.test(source);

const WRITES_ELSEWHERE = ['astro.config.ts', 'src/cli/dot_env.ts'];

describe('the [Data handling] path list', () => {
  it('owns every file that writes, bar the ones writing where no reader of the site looks', () => {
    const listed = listedBySection().get(DATA_HANDLING) ?? [];
    const unlisted = sourcesOf('compiled')
      .filter(({ source }) => writesToDisk(source))
      .map(({ name }) => name)
      .filter((name) => !listed.some((path) => covers(path, name)));

    expect(
      unlisted,
      'CODEOWNERS is the one list of the paths that decide what a public site carries. A module that writes the published files and is not on it is reviewed by the catch-all.', // prettier-ignore
    ).toEqual(WRITES_ELSEWHERE);
  });

  it('names nothing that has since been renamed or deleted', () => {
    const listed = [...listedBySection().values()].flat().filter((path) => path !== CATCH_ALL);

    expect(listed.filter((path) => !existsSync(join(ROOT, path)))).toEqual([]);
  });

  it('read CODEOWNERS and the whole compiled tree to say so', () => {
    const listed = listedBySection();
    const read = sourcesOf('compiled').map(({ name }) => name);

    expect(listed.get(DATA_HANDLING)).toContain('/src/cli/publishability/');
    expect([...listed.values()].flat()).toContain(CATCH_ALL);
    expect(read.length).toBeGreaterThan(100);
    expect(read).toContain('src/cli/run/etl_processor.ts');
    expect(read).toContain('astro.config.ts');
  });

  it.each([
    ['a write', "import { writeFile } from 'node:fs/promises';\nawait writeFile(path, data);", true],
    [
      'a directory being made',
      "import { mkdir } from 'node:fs/promises';\nawait mkdir(out, { recursive: true });",
      true,
    ],
    ['one made through a namespace', "import fs from 'node:fs/promises';\nawait fs.mkdir(out);", true],
    ['a synchronous write', "import { writeFileSync } from 'node:fs';\nwriteFileSync(path, data);", true],
    ['a copy', "import { copyFile } from 'node:fs/promises';\nawait copyFile(from, to);", true],
    ['one reached without the node: prefix', "import { writeFile } from 'fs/promises';\nawait writeFile(p, d);", true],
    [
      'a processor, which writes by inheriting `load`',
      'export class NoteETLProcessor extends ETLProcessor<Note[]> {',
      true,
    ],
    [
      'one whose generics run onto the next line',
      'export class NoteETLProcessor extends ETLProcessor<\n  Note[],\n> {',
      true,
    ],
    ['one reaching the base class through another', 'export class NoteETLProcessor extends BaseETLProcessor {', true],
    [
      'one extending an aliased import of it',
      "import { ETLProcessor as Base } from '../etl_processor';\nexport class NoteETLProcessor extends Base<Note[]> {",
      true,
    ],
    ['one named against the convention', 'export class Notes extends ETLProcessor<Note[]> {', true],
    ['a read', "import { readFile } from 'node:fs/promises';\nconst data = await readFile(path);", false],
    ['a synchronous read', "import { readFileSync } from 'node:fs';\nreadFileSync(path, 'utf8');", false],
    ['a verb of our own', "import { rename } from './naming';\nrename(record);", false],
    ['a module of our own called fs', "import { rename } from './fs';\nrename(record);", false],
    ['a caller that only constructs a processor', 'await new NoteETLProcessor({ published: true }).process();', false],
  ])('finds %s', (_case, source, expected) => {
    expect(writesToDisk(source)).toBe(expected);
  });

  it.each([
    ['a directory covers what is under it', '/src/cli/issues/', 'src/cli/issues/issue_etl.ts', true],
    ['a directory covers what is deeper still', '/src/shared/', 'src/shared/graphql/queries.ts', true],
    ['a file covers itself', '/src/cli/etl_processor.ts', 'src/cli/etl_processor.ts', true],
    ['a file covers no neighbour', '/src/cli/etl_processor.ts', 'src/cli/etl_processor_extra.ts', false],
    ['a directory covers no sibling starting the same', '/src/cli/epics/', 'src/cli/epics_old/epics_etl.ts', false],
  ])('%s', (_case, listed, name, expected) => {
    expect(covers(listed, name)).toBe(expected);
  });
});

import { describe, expect, it } from 'vitest';
import { GL_UTILITIES } from '../web/styles/glUtilities';
import { BUILT, builtinOf, importsOf, packageOf, reachedFrom, resolve } from './tree';

describe('what a file imports', () => {
  it('reads a static import, its specifier and what it binds', () => {
    const line = "import { gather, type Sink as Into } from '~/cli/gather';";

    expect(importsOf(line)).toEqual([
      {
        specifier: '~/cli/gather',
        typeOnly: false,
        glob: false,
        start: line.indexOf('~'),
        bindings: [
          { imported: 'gather', local: 'gather', typeOnly: false },
          { imported: 'Sink', local: 'Into', typeOnly: true },
        ],
      },
    ]);
  });

  const value = (imported: string, local = imported) => ({ imported, local, typeOnly: false });

  it.each([
    ['a default', "import Layout from '../layouts/Layout.astro';", false, [value('default', 'Layout')]],
    ['a namespace', "import * as path from 'node:path';", false, [value('*', 'path')]],
    ['a default beside names', "import ts, { SyntaxKind } from 'typescript';", false, [value('default', 'ts'), value('SyntaxKind')]], // biome-ignore format: one case a line
    ['a clause of types alone', "import type { Stats } from 'node:fs';", true, [{ imported: 'Stats', local: 'Stats', typeOnly: true }]], // biome-ignore format: one case a line
    ['a clause of nothing but inline types, which the compiler keeps', "import { type Sink } from '~/cli/sink';", false, [{ imported: 'Sink', local: 'Sink', typeOnly: true }]], // biome-ignore format: one case a line
    ['a re-export, which binds nothing here', "export { GET as HEAD } from '../up/probing';", false, []],
    ['a type-only re-export', "export type { Sink } from '~/cli/sink';", true, []],
    ['a clause over lines', "import {\n  gather,\n  type Sink,\n} from '~/cli/gather';", false, [value('gather'), { imported: 'Sink', local: 'Sink', typeOnly: true }]], // biome-ignore format: one case a line
  ])('reads %s', (_case, line, typeOnly, bindings) => {
    expect(importsOf(line).map((found) => ({ typeOnly: found.typeOnly, bindings: found.bindings }))).toEqual([
      { typeOnly, bindings },
    ]);
  });

  it.each([
    ['one for its side effects', "import '../styles/fonts.css';", '../styles/fonts.css', false],
    ['one taken when it is wanted', "const { Pool } = await import('pg');", 'pg', false],
    ['one taken as text', "import raw from '../../out/epics.json?raw';", '../../out/epics.json?raw', false],
    ['one built from a template', `await import(\`../../tmp/\${file}.json\`);`, `../../tmp/\${file}.json`, true],
    ['a glob of a directory', "import.meta.glob('../../tmp/*.json');", '../../tmp/*.json', true],
    ['a stylesheet pulled in by a stylesheet', '@import "tailwindcss";', 'tailwindcss', false],
    ['one pulled in by address', "@import url('./theme.css');", './theme.css', false],
    ['one referenced by a rule', '@reference "./theme.css";', './theme.css', false],
    ['the files a stylesheet leaves Tailwind to read', '@source not "../**/*.stories.ts";', '../**/*.stories.ts', true],
  ])('reads %s', (_case, line, specifier, glob) => {
    const [found, ...more] = importsOf(line);

    expect({ specifier: found?.specifier, glob: found?.glob, start: found?.start, more }).toEqual({
      specifier,
      glob,
      start: line.indexOf(specifier),
      more: [],
    });
  });

  it.each([
    ['a specifier named outside any import', "const where = 'node:fs';"],
    ['a property named for it', "config.import('abc');"],
    ['a file a stylesheet reaches, which is an asset', 'src: url("@gitlab/fonts/gitlab-sans/GitLabSans.woff2");'],
    ['one an inline style reaches', `<div style="background: url('../img/x.png')"></div>`],
  ])('reads no import in %s', (_case, line) => {
    expect(importsOf(line)).toEqual([]);
  });
});

describe('the file a specifier names', () => {
  const MODE = 'src/service/serving/mode.ts';
  const REPORTS = 'src/service/serving/reports.ts';
  const LAYOUT = 'src/web/layouts/Layout/Layout.astro';

  it.each([
    ['a neighbour', MODE, './store', 'src/service/serving/store.ts'],
    ['one on the alias', REPORTS, '~/cli/published_data', 'src/cli/published_data.ts'],
    ['a component, written in another extension', REPORTS, '~/web/layouts/Layout/Layout.astro', LAYOUT],
    ['one named without its extension', REPORTS, '~/web/layouts/Layout/Layout', LAYOUT],
    ['an asset, which is a file if not a module', 'src/web/layouts/Layout/Layout.astro', '../../assets/fonts/GitLabSans-Regular.ttf?url', 'src/web/assets/fonts/GitLabSans-Regular.ttf'], // biome-ignore format: one case a line
    ['a package, which names no file here', REPORTS, 'zod', undefined],
    ['what the build writes, which is no source', 'src/web/styles/theme.css', '../../../tmp/gl-utilities.css', undefined], // biome-ignore format: one case a line
  ])('follows %s', (_case, from, specifier, expected) => {
    expect(resolve(from, specifier)).toBe(expected);
  });

  it('knows the file the gl- utilities are written to by the name the integration writes', () => {
    expect([...BUILT]).toContain(GL_UTILITIES);
  });

  it('throws on a module of ours that names no file, rather than drop the edge', () => {
    expect(() => resolve(MODE, './nowhere')).toThrow(`${MODE} names ./nowhere, which is no file`);
    expect(() => resolve(MODE, '..')).toThrow(`${MODE} names .., which is no file`);
  });
});

describe('what a file reaches', () => {
  const names = (entries: string[]) => reachedFrom(entries).map(({ name }) => name);

  it('is every module it runs, through however many it takes, itself included', () => {
    expect(names(['src/service/authorising/session.ts'])).toEqual([
      'src/service/authorising/authorisation.ts',
      'src/service/authorising/browser.ts',
      'src/service/authorising/session.ts',
      'src/shared/handleAvatarUrl.ts',
    ]);
  });

  it('is none of what it imports for types alone, which the compiler erases', () => {
    expect(names(['src/service/serving/holding.ts'])).toEqual([
      'src/service/serving/holding.ts',
      'src/shared/usernames.ts',
    ]);
  });

  it('starts from a source file, or names the one it could not', () => {
    expect(() => reachedFrom(['src/nowhere.ts'])).toThrow('src/nowhere.ts is not a compiled source file');
  });
});

describe('what a specifier names outside this repository', () => {
  it.each([
    ['a builtin', 'node:async_hooks', 'node:async_hooks'],
    ['a submodule node names in its own list', 'node:fs/promises', 'node:fs/promises'],
    ['a submodule that list has never held', 'node:fs/whatever', 'node:fs'],
    ['one without the prefix', 'fs', 'fs'],
    ['a package that is not one', 'graphql-request', undefined],
  ])('reads the builtin in %s', (_case, specifier, expected) => {
    expect(builtinOf(specifier)).toBe(expected);
  });

  it.each([
    ['a package', 'graphql-request', 'graphql-request'],
    ['a deep import of one', 'echarts/core', 'echarts'],
    ['a scoped one', '@gitlab/fonts/gitlab-sans/GitLabSans.woff2', '@gitlab/fonts'],
    ['a builtin, which is no package', 'node:fs', undefined],
    ['one without the prefix', 'fs', undefined],
    ['a module the framework makes', 'astro:content', undefined],
    ['a path, which is no package', '~/shared/capabilities', undefined],
    ['one from the root', '/img/x.png', undefined],
    ['an address on the web without its scheme', '//cdn.example.com/a.css', undefined],
  ])('reads the package in %s', (_case, specifier, expected) => {
    expect(packageOf(specifier)).toBe(expected);
  });
});

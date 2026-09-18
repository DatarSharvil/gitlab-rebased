import { isAbsolute } from 'node:path';
import { describe, expect, it } from 'vitest';
import { directoriesIn, filesOf, type Part, partOf, SPLIT, sourcesOf, views } from './tree';

// Every rule beside this one reads the tree through `sourcesOf`, so a walk that quietly stopped
// early, or a filter that quietly took everything, would pass each of them rather than fail it:
// most of those rules assert an absence. These say what the walk reached and what it left out.
const names = (part: Part): string[] => sourcesOf(part).map(({ name }) => name);

describe('the source tree', () => {
  it('walks a part to its leaves, not just its own directory', () => {
    expect(names('cli')).toContain('src/cli/main.ts');
    expect(names('cli')).toContain('src/cli/network_graph/queries/epic_hierarchy.ts');
  });

  it('names every file relative to the repository root, which is resolved here alone', () => {
    for (const { path, name } of sourcesOf('browser')) {
      expect(isAbsolute(path)).toBe(true);
      expect(isAbsolute(name)).toBe(false);
      expect(path.endsWith(name)).toBe(true);
    }
  });

  // A rule counts matches in the text it is handed, so a file read as empty is a file with nothing
  // wrong in it.
  it('hands over the text of each file it read', () => {
    const main = sourcesOf('cli').find(({ name }) => name === 'src/cli/main.ts');

    expect(main?.source).toContain('commander');
  });

  it('takes the source files and leaves the assets and the manifests', () => {
    expect(names('web')).toContain('src/web/styles/fonts.css');
    expect(names('web')).not.toContain('src/web/assets/icons/epic-closed.svg');
    expect(names('web')).not.toContain('src/web/assets/fonts/OFL.txt');
    expect(names('cli')).not.toContain('src/cli/tsconfig.json');
    // Named on a file that is there: `not.toContain` on a deleted one holds for the wrong reason.
    expect(names('compiled')).not.toContain('README.md');
  });

  // A rule that counts the sites reading something counts the ones a test helper holds, so the
  // helpers are in and only the tests themselves are out.
  it('leaves out the tests and keeps the helpers beside them', () => {
    expect(names('cli')).not.toContain('src/cli/published_data.test.ts');
    expect(names('browser')).not.toContain('src/shared/fileExtension.test.ts');
    expect(names('cli')).toContain('src/cli/testing/gitlab_double.ts');
    expect(names('web')).toContain('src/web/testing/carried.ts');
  });

  // A rule about where a file sits, or what it names, rules on a test as much as on a module. Left
  // to `sourcesOf` it would read `src/rules` as one file, that part being thirteen tests and `tree`.
  it('hands the tests over as well, to a rule the build has no say in', () => {
    const all = filesOf('cli').map(({ name }) => name);

    expect(all).toContain('src/cli/published_data.test.ts');
    expect(all).toContain('src/cli/main.ts');
    expect(all).not.toContain('src/cli/tsconfig.json');
    expect(filesOf('cli').length).toBeGreaterThan(sourcesOf('cli').length);
  });

  it('gives each part the directories it is made of and no others', () => {
    expect(names('web')).not.toContain('src/shared/capabilities.ts');
    expect(names('browser')).toContain('src/shared/capabilities.ts');
    expect(names('browser')).not.toContain('src/cli/main.ts');
    expect(names('pages').every((name) => name.startsWith('src/web/pages/'))).toBe(true);
  });

  // The root is the one directory read for its own files alone. Descending into it would take in
  // `node_modules/` and the directories the build writes.
  it('reads the repository root for its configs without descending into it', () => {
    const compiled = names('compiled');

    expect(compiled).toContain('astro.config.ts');
    expect(compiled).toContain('eslint.config.mjs');
    expect(compiled).toContain('src/cli/main.ts');
    expect(compiled).toContain('src/web/pages/index.astro');
    expect(compiled).toContain('src/rules/tree.ts');
    expect(compiled.filter((name) => /^(node_modules|tmp|public|\.astro|e2e|doc)\//.test(name))).toEqual([]);
  });

  it('reports a part in one settled order, so a rule that lists what it read reads the same twice', () => {
    expect(names('browser')).toEqual([...names('browser')].sort());
  });

  // A part of the split is a directory of `src/`, not one of the overlapping views above: a file is
  // in exactly one, which is what lets a rule ask whether two files are in the same one.
  it('puts every file it reads in exactly one part of the split, and the configs in none', () => {
    expect(SPLIT).toEqual(['src/cli', 'src/rules', 'src/service', 'src/shared', 'src/web']);
    expect(partOf('src/web/pages/index.astro')).toBe('src/web');
    expect(partOf('src/service/serving/reports.ts')).toBe('src/service');
    expect(partOf('src/shared/capabilities.ts')).toBe('src/shared');
    expect(partOf('astro.config.ts')).toBeUndefined();
    expect(partOf('tmp/published/user.json')).toBeUndefined();
    // A part is not in itself, so `src/web` names the directory and never a file of it.
    expect(partOf('src/web')).toBeUndefined();
  });

  // The views are found by their name rather than by a directory, so a rule counting them reads
  // here: one that filtered for itself would go on passing over a view renamed out from under it.
  it('names the views, which are a page each and sit in no directory of their own', () => {
    const found = views().map(({ name }) => name);

    expect(found).toContain('src/web/overview/OverviewView.astro');
    expect(found.filter((name) => !name.endsWith('View.astro'))).toEqual([]);
    expect(found.length).toBe(names('pages').filter((name) => name.endsWith('.astro')).length);
  });

  it('names the directories immediately under one, and nothing deeper', () => {
    expect(directoriesIn('src/web')).toContain('src/web/figures');
    expect(directoriesIn('src/web')).not.toContain('src/web/assets/icons');
    expect(directoriesIn('src/web')).not.toContain('src/web/pages/index.astro');
  });

  // Asking the files would answer for the directories holding one, which is every directory but
  // the kind a misfiling leaves behind.
  it('names a directory holding no source file, which no part of the tree would surface', () => {
    expect(names('web')).not.toContain('src/web/assets/favicons/favicon.ico');
    expect(directoriesIn('src/web/assets')).toContain('src/web/assets/favicons');
  });
});

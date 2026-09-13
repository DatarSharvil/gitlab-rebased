import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The repository root, resolved here and nowhere else. Exported for whatever reads something the
 * tree does not hold: the pipeline definition, the manifest, an installed package's manifest, the
 * generated map of what the gather publishes.
 */
export const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

/**
 * The repository root as a directory a part is made of, read for its own files and not descended
 * into: everything under it is either `src/` or written by a build.
 */
const CONFIGS = '.';

/**
 * The parts of the tree, named here and nowhere else. A rule names the part it rules on, so which
 * directories a part is made of — and which side `shared/` is on — is settled once rather than
 * spelled out again, and differently, by each rule that scans.
 */
const PARTS = {
  /** The CLI: the half that holds a token, talks to the API and writes the published files. */
  cli: ['src/cli'],
  /** The web app: every template, island and module Astro builds a page out of. */
  web: ['src/web'],
  /** The pages, where a page reads its data and decides what each island is handed. */
  pages: ['src/web/pages'],
  /**
   * The web app and what it shares with the CLI. Both reach a reader's browser, so a rule about
   * what that browser fetches, connects to or observes covers `shared/` too. The CLI renders no
   * markup and has no document to watch.
   */
  browser: ['src/web', 'src/shared'],
  /**
   * Everything that can name a package or reach a file: all of `src/`, so a directory added beside
   * the two halves is ruled on without anything here being told about it, and the root configs.
   */
  compiled: ['src', CONFIGS],
} as const satisfies Record<string, readonly string[]>;

export type Part = keyof typeof PARTS;

/** What the tree holds to be read: a template, an island, a module, a stylesheet, a test. */
const SOURCE_FILE = /\.(astro|vue|css|html|ts|js|mjs)$/;
/** What the build does not compile or ship: a test. A helper beside one is not a test, and stays in. */
const A_TEST = /\.test\.ts$/;

export interface SourceFile {
  /** Absolute, for a rule that resolves a path against this file rather than reading it. */
  readonly path: string;
  /** Relative to the repository root, with `/` on every platform: what a tally is keyed by. */
  readonly name: string;
  /** The file's text. */
  readonly source: string;
}

const pathsUnder = (dir: string, descend: boolean): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);

    if (statSync(path).isDirectory()) {
      return descend ? pathsUnder(path, true) : [];
    }
    return SOURCE_FILE.test(entry) ? [path] : [];
  });

const walkPart = (part: Part): readonly SourceFile[] =>
  PARTS[part]
    .flatMap((dir) => pathsUnder(join(ROOT, dir), dir !== CONFIGS))
    .map((path) => ({ path, name: relative(ROOT, path).split(sep).join('/'), source: readFileSync(path, 'utf8') }))
    .sort((one, other) => (one.name < other.name ? -1 : 1));

const walked = new Map<Part, readonly SourceFile[]>();
const withoutTests = new Map<Part, readonly SourceFile[]>();

/**
 * Every file of a part of the tree: the root resolved, the assets left out, and each file's text
 * read. The tests are in, so a rule about where a file sits or what it names rules on them too —
 * they are files in the tree like any other, and a test names a file in another part as readily as
 * a module does. The tree does not change under a run, so a part is walked once however many rules
 * ask for it, and the list they share is read-only.
 */
export const filesOf = (part: Part): readonly SourceFile[] => {
  const files = walked.get(part) ?? walkPart(part);
  walked.set(part, files);

  return files;
};

/**
 * The source files of a part: what the build compiles or ships, which is `filesOf` without the
 * tests. A rule counting the sites of some behaviour reads here, because a test exhibits none.
 */
export const sourcesOf = (part: Part): readonly SourceFile[] => {
  const files = withoutTests.get(part) ?? filesOf(part).filter(({ name }) => !A_TEST.test(name));
  withoutTests.set(part, files);

  return files;
};

/**
 * The directories immediately under one, named the same way. A rule that rules on where a directory
 * is asks here rather than inferring it from the files above: a directory holding only assets holds
 * no source file to be inferred from, and is the one a misfiling is likeliest to leave behind.
 */
export const directoriesIn = (name: string): string[] =>
  readdirSync(join(ROOT, name), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `${name}/${entry.name}`)
    .sort();

/**
 * The directories `src/` is split into — the CLI, the web app, the shared modules, the rules — read
 * off the tree rather than listed, so a directory added beside the four is one of them without this
 * being told about it. Coarser than `PARTS` above, which are views a rule scans and overlap: a page
 * is in three of those at once, and in exactly one of these.
 */
export const SPLIT = directoriesIn('src');

/**
 * Which of them a file is in, or `undefined` for a file in none: the root configs, and whatever the
 * build writes. A rule that turns on where one file sits relative to another asks here, so the
 * split is read off the tree rather than spelled out again, and differently, by each such rule.
 */
export const partOf = (name: string): string | undefined => SPLIT.find((part) => name.startsWith(`${part}/`));

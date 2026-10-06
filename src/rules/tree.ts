import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

const CONFIGS = '.';

const PARTS = {
  cli: ['src/cli'],
  web: ['src/web'],
  pages: ['src/web/pages'],
  service: ['src/service'],
  routes: ['src/service/pages'],
  browser: ['src/web', 'src/service', 'src/shared'],
  fork: ['src/web', 'src/shared'],
  compiled: ['src', CONFIGS],
  written: ['src', 'e2e', 'scripts', CONFIGS],
} as const satisfies Record<string, readonly string[]>;

export type Part = keyof typeof PARTS;

const SOURCE_FILE = /\.(astro|vue|css|html|ts|js|mjs)$/;
const A_TEST = /\.test\.ts$/;

export interface SourceFile {
  /** Absolute. */
  readonly path: string;
  /** Relative to the repository root, with `/` on every platform. */
  readonly name: string;
  readonly source: string;
}

const ANYTHING = /./;

const pathsUnder = (dir: string, descend: boolean, wanted: RegExp): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);

    if (statSync(path).isDirectory()) {
      return descend ? pathsUnder(path, true, wanted) : [];
    }
    return wanted.test(entry) ? [path] : [];
  });

const read = (paths: readonly string[]): readonly SourceFile[] =>
  paths
    .map((path) => ({ path, name: relative(ROOT, path).split(sep).join('/'), source: readFileSync(path, 'utf8') }))
    .sort((one, other) => (one.name < other.name ? -1 : 1));

const walkPart = (part: Part): readonly SourceFile[] =>
  read(PARTS[part].flatMap((dir) => pathsUnder(join(ROOT, dir), dir !== CONFIGS, SOURCE_FILE)));

/** Every file under a part, whatever it is written in: what a build publishes is not only what compiles. */
export const everythingIn = (part: Part): readonly SourceFile[] =>
  read(PARTS[part].flatMap((dir) => pathsUnder(join(ROOT, dir), true, ANYTHING)));

const walked = new Map<Part, readonly SourceFile[]>();
const withoutTests = new Map<Part, readonly SourceFile[]>();

export const filesOf = (part: Part): readonly SourceFile[] => {
  const files = walked.get(part) ?? walkPart(part);
  walked.set(part, files);

  return files;
};

export const sourcesOf = (part: Part): readonly SourceFile[] => {
  const files = withoutTests.get(part) ?? filesOf(part).filter(({ name }) => !A_TEST.test(name));
  withoutTests.set(part, files);

  return files;
};

const DOCUMENTS = ['AGENTS.md', 'CONTEXT.md', 'CONTRIBUTING.md', 'README.md'];
const GENERATED = 'doc/generated';

const markdownUnder = (dir: string): string[] =>
  readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const name = `${dir}/${entry.name}`;

    if (entry.isDirectory()) return name === GENERATED ? [] : markdownUnder(name);
    return entry.name.endsWith('.md') ? [name] : [];
  });

let written: readonly SourceFile[] | undefined;

export const documents = (): readonly SourceFile[] => {
  written ??= [...DOCUMENTS, ...markdownUnder('doc')]
    .sort()
    .map((name) => ({ path: join(ROOT, name), name, source: readFileSync(join(ROOT, name), 'utf8') }));

  return written;
};

const A_VIEW = /View\.astro$/;

export const views = (): readonly SourceFile[] => sourcesOf('web').filter(({ name }) => A_VIEW.test(name));

export const directoriesIn = (name: string): string[] =>
  readdirSync(join(ROOT, name), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => `${name}/${entry.name}`)
    .sort();

export const SPLIT = directoriesIn('src');

export const partOf = (name: string): string | undefined => SPLIT.find((part) => name.startsWith(`${part}/`));

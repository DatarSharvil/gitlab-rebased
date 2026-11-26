import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, join, posix, relative, sep } from 'node:path';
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
  written: ['src', 'e2e', 'scripts', '.storybook', CONFIGS],
} as const satisfies Record<string, readonly string[]>;

export type Part = keyof typeof PARTS;

const EXTENSIONS = ['ts', 'vue', 'astro', 'js', 'mjs', 'css', 'html'];
const SOURCE_FILE = new RegExp(`\\.(${EXTENSIONS.join('|')})$`);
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

export const tally = (
  files: readonly SourceFile[],
  count: RegExp | ((file: SourceFile) => number),
): Record<string, number> =>
  Object.fromEntries(
    files
      .map(
        (file) => [file.name, count instanceof RegExp ? [...file.source.matchAll(count)].length : count(file)] as const,
      )
      .filter(([, found]) => found > 0),
  );

export const scripts = (): Readonly<Record<string, string>> =>
  JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts ?? {};

/** Read by line: no YAML parser is a dependency. */
export const blockOf = (yaml: string, key: string, indent = ''): string => {
  const lines = yaml.split('\n');
  const start = lines.indexOf(`${indent}${key}:`);
  if (start < 0) return '';
  const end = lines.findIndex((line, at) => at > start && line !== '' && !line.startsWith(`${indent} `));

  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n');
};

export const ciJob = (name: string): string => blockOf(readFileSync(join(ROOT, '.gitlab-ci.yml'), 'utf8'), name);

let named: ReadonlyMap<string, SourceFile> | undefined;

export const sourceOf = (name: string): string => {
  named ??= new Map(filesOf('compiled').map((file) => [file.name, file]));
  const found = named.get(name);

  if (found === undefined) throw new Error(`${name} is not in the tree: what this rules on has moved`);
  return found.source;
};

/** Which of the files name something, the ones a rule exempts left out. */
export const naming = (pattern: RegExp, files: readonly SourceFile[], allowed: readonly string[] = []): string[] =>
  files.filter(({ name, source }) => !allowed.includes(name) && pattern.test(source)).map(({ name }) => name);

export interface Binding {
  readonly imported: string;
  readonly local: string;
  readonly typeOnly: boolean;
}

export interface Import {
  readonly specifier: string;
  /** `verbatimModuleSyntax` keeps a clause of inline types, so only `import type` is erased. */
  readonly typeOnly: boolean;
  readonly bindings: readonly Binding[];
  readonly start: number;
  readonly glob: boolean;
}

const FROM =
  /\b(?<keyword>import|export)\s+(?<type>type\s+(?!from\s*['"])(?=[\w$*{]))?(?<clause>[\w$\s,*{}]*?)\s*\bfrom\s*(?<quote>['"])(?<specifier>[^'"]+)\k<quote>/dg;

const WITHOUT_A_CLAUSE: readonly (readonly [RegExp, boolean])[] = [
  [/(?<![\w$.])import\s*(['"])(?<specifier>[^'"]+)\1/dg, false],
  [/(?<![\w$.])import\s*\(\s*(['"`])(?<specifier>[^'"`]+)\1/dg, false],
  [/\bimport\.meta\.glob\s*\(\s*(['"`])(?<specifier>[^'"`]+)\1/dg, true],
  [/@(?:import|reference)\s+url\(\s*(['"]?)(?<specifier>[^'")\s]+)\1\s*\)/dg, false],
  [/@reference\s*(['"])(?<specifier>[^'"]+)\1/dg, false],
  [/@source\s+(?:not\s+)?(['"])(?<specifier>[^'"]+)\1/dg, true],
];

const NAMED = /^(type\s+)?([\w$]+)(?:\s+as\s+([\w$]+))?$/;
const NAMESPACE = /\*\s*as\s+([\w$]+)/;
const DEFAULT = /^\s*([\w$]+)\s*(?:,|$)/;

const bindingsIn = (clause: string, typeOnly: boolean): Binding[] => {
  const named = (/\{([^}]*)\}/.exec(clause)?.[1] ?? '')
    .split(',')
    .map((entry) => NAMED.exec(entry.trim()))
    .filter((found) => found !== null)
    .map(([, type, imported, local]) => ({
      imported,
      local: local ?? imported,
      typeOnly: typeOnly || type !== undefined,
    }));
  const namespace = NAMESPACE.exec(clause)?.[1];
  const byDefault = DEFAULT.exec(clause)?.[1];

  return [
    ...(byDefault === undefined ? [] : [{ imported: 'default', local: byDefault, typeOnly }]),
    ...(namespace === undefined ? [] : [{ imported: '*', local: namespace, typeOnly }]),
    ...named,
  ];
};

const startOf = (found: RegExpExecArray): number => found.indices?.groups?.specifier?.[0] ?? found.index;

export const importsOf = (source: string): readonly Import[] =>
  [
    ...[...source.matchAll(FROM)].map((found) => {
      const { keyword, type, clause = '', specifier = '' } = found.groups ?? {};

      return {
        specifier,
        typeOnly: type !== undefined,
        bindings: keyword === 'import' ? bindingsIn(clause, type !== undefined) : [],
        start: startOf(found),
        glob: false,
      };
    }),
    ...WITHOUT_A_CLAUSE.flatMap(([pattern, glob]) =>
      [...source.matchAll(pattern)].map((found) => {
        const specifier = found.groups?.specifier ?? '';

        return {
          specifier,
          typeOnly: false,
          bindings: [],
          start: startOf(found),
          glob: glob || specifier.includes('${'),
        };
      }),
    ),
  ].sort((one, other) => one.start - other.start);

const OURS = /^(?:\.|~\/)/;

const aFile = (name: string): boolean => {
  const path = join(ROOT, name);

  return existsSync(path) && statSync(path).isFile();
};

/** Written by the build before anything reads them, so absent from a checkout no build has run in. */
export const BUILT = new Set(['tmp/gl-utilities.css']);

export const resolve = (from: string, specifier: string): string | undefined => {
  const path = specifier.split(/[?#]/)[0];
  if (!OURS.test(path)) return undefined;

  const base = path.startsWith('~/') ? posix.join('src', path.slice(2)) : posix.join(posix.dirname(from), path);
  if (BUILT.has(base)) return undefined;
  const found = [base, ...EXTENSIONS.map((extension) => `${base}.${extension}`)].find(aFile);

  if (found === undefined) {
    throw new Error(
      `${from} names ${specifier}, which is no file: point it at one, or teach resolve in tree.ts its spelling`,
    );
  }
  return found;
};

/** Both spellings of every builtin: biome only warns on a bare `fs`, and `biome check` exits zero on a warning. */
const BUILTINS = new Set(builtinModules.flatMap((name) => [name, `node:${name}`]));

export const builtinOf = (specifier: string): string | undefined =>
  [specifier, specifier.split('/')[0]].find((name) => BUILTINS.has(name));

export const packageOf = (specifier: string): string | undefined => {
  if (/^[./~]/.test(specifier) || specifier.includes(':') || builtinOf(specifier) !== undefined) return undefined;

  const parts = specifier.split('/');

  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
};

let compiled: ReadonlyMap<string, SourceFile> | undefined;

const compiledByName = (): ReadonlyMap<string, SourceFile> => {
  compiled ??= new Map(sourcesOf('compiled').map((file) => [file.name, file]));

  return compiled;
};

export const filesImportedBy = ({ name, source }: Pick<SourceFile, 'name' | 'source'>): string[] =>
  importsOf(source)
    .filter(({ typeOnly, glob }) => !typeOnly && !glob)
    .map(({ specifier }) => resolve(name, specifier))
    .filter((target) => target !== undefined);

export const reachedFrom = (entries: readonly string[]): readonly SourceFile[] => {
  const sources = compiledByName();
  const reached = new Map<string, SourceFile>();
  const walk = (file: SourceFile): void => {
    if (reached.has(file.name)) return;
    reached.set(file.name, file);

    for (const target of filesImportedBy(file)) {
      const next = sources.get(target);
      if (next !== undefined) walk(next);
    }
  };

  for (const entry of entries) {
    const file = sources.get(entry);

    if (file === undefined) throw new Error(`${entry} is not a compiled source file: name the file it moved to`);
    walk(file);
  }
  return [...reached.values()].sort((one, other) => (one.name < other.name ? -1 : 1));
};

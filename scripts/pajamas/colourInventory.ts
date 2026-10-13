import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
export const MAP = join(ROOT, 'scripts/pajamas/colourMap.json');
const SCANNED = ['src/web', 'src/service'];
const SKIPPED = 'src/web/assets';
const SOURCE = /\.(vue|astro|ts|css)$/;
const A_TEST = /\.test\.ts$/;

const PALETTE =
  '(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|primary)-\\d{2,3}';
const KEYWORD = '(?:white|black|transparent|current|inherit|gitlab-orange)';
const ARBITRARY = '(?:\\[(?:#|rgb|rgba|hsl|hsla|oklch|color|var\\()[^\\]]*\\]|\\(--[^)]+\\))';
const VALUE = `(?:${PALETTE}|${KEYWORD}|${ARBITRARY})(?:/(?:\\d+|\\[[^\\]]+\\]))?`;
const FAMILY =
  '(?:bg|text|border(?:-[xytrblse])?|ring-offset|ring|outline|divide|fill|stroke|from|via|to|placeholder|accent|caret|shadow|decoration|inset-ring|inset-shadow)';
const COLOUR = new RegExp(`^-?(${FAMILY})-${VALUE}$`);
const RESPONSIVE = /^(sm|md|lg|xl|2xl|max-(sm|md|lg|xl)|(min|max)-\[.*\])$/;
const INTERPOLATED = /\b(bg|text|border|ring|from|via|to|fill|stroke|divide|outline)-\$\{/;
const DARK_TERNARY =
  /(!\s*)?\b(?:props\.)?is[A-Z]?[dD]ark(?:Mode)?(?:\.value)?\s*\?\s*(['"`])((?:(?!\2).)*)\2\s*:\s*(['"`])((?:(?!\4).)*)\4/dg;
const CLASS_ATTRIBUTE = /(?:^|\s)(:class|v-bind:class|class:list|class)\s*=\s*/g;

export interface Token {
  readonly bare: string;
  readonly key: string;
  readonly dark: boolean;
  readonly responsive: readonly string[];
}

/** A string literal or attribute value, and the offset of its first character in the file. */
export interface Literal {
  readonly text: string;
  readonly at: number;
}

export interface Unit {
  readonly file: string;
  readonly kind: 'template' | 'script' | 'apply';
  readonly strings: readonly Literal[];
  readonly darkStrings?: readonly Literal[];
  readonly ternary?: { readonly start: number; readonly end: number };
  readonly staticClass?: string;
}

export interface Placed extends Token {
  readonly raw: string;
  readonly at: number;
}

export interface Pair {
  readonly pair: string;
  readonly light?: Placed;
  readonly dark?: Placed;
}

export interface Found {
  readonly pair: string;
  readonly light: string | null;
  readonly dark: string | null;
  readonly files: Record<string, number>;
  readonly responsive: readonly string[];
}

export const variantsOf = (token: string): string[] => {
  const parts = [''];
  let depth = 0;
  for (const character of token) {
    if (character === '[' || character === '(') depth += 1;
    if (character === ']' || character === ')') depth -= 1;
    if (character === ':' && depth === 0) parts.push('');
    else parts[parts.length - 1] += character;
  }
  return parts;
};

export const isResponsive = (variant: string): boolean => RESPONSIVE.test(variant);

export const parse = (raw: string): Token | undefined => {
  const parts = variantsOf(raw);
  const utility = (parts.pop() ?? '').replace(/^!|!$/g, '');
  const family = COLOUR.exec(utility)?.[1];
  if (family === undefined) return undefined;

  const state = parts.filter((part) => part !== 'dark' && !RESPONSIVE.test(part));
  return {
    bare: [...parts.filter((part) => !RESPONSIVE.test(part)), utility].join(':'),
    key: `${state.join(':')}|${family}`,
    dark: parts.includes('dark'),
    responsive: parts.filter((part) => RESPONSIVE.test(part)),
  };
};

const after = (source: string, needle: string, from: number): number => {
  const at = source.indexOf(needle, from);
  return at === -1 ? source.length : at + needle.length;
};

const literals = (source: string, base: number): (Literal & { array: number })[] => {
  const found: (Literal & { array: number })[] = [];
  const arrays: number[] = [];
  let at = 0;
  while (at < source.length) {
    const character = source[at];
    if (character === '/' && source[at + 1] === '/') at = after(source, '\n', at);
    else if (character === '/' && source[at + 1] === '*') at = after(source, '*/', at + 2);
    else if (character === '"' || character === "'" || character === '`') {
      let end = at + 1;
      while (end < source.length && source[end] !== character) end += source[end] === '\\' ? 2 : 1;
      found.push({ text: source.slice(at + 1, end), at: base + at + 1, array: arrays.at(-1) ?? -1 - found.length });
      at = end + 1;
    } else {
      if (character === '[') arrays.push(at);
      if (character === ']') arrays.pop();
      at += 1;
    }
  }
  return found;
};

const grouped = (source: string, base: number): Literal[][] => {
  const groups = new Map<number, Literal[]>();
  for (const { text, at, array } of literals(source, base))
    groups.set(array, [...(groups.get(array) ?? []), { text, at }]);
  return [...groups.values()];
};

const blank = (text: string): string => ' '.repeat(text.length);

const darkTernaries = (file: string, kind: Unit['kind'], source: string, base: number, units: Unit[]): string => {
  for (const match of source.matchAll(DARK_TERNARY)) {
    const [, negated, , first, , second] = match;
    const indices = match.indices ?? [];
    const one = { text: first, at: base + (indices[3]?.[0] ?? 0) };
    const other = { text: second, at: base + (indices[5]?.[0] ?? 0) };
    const ternary = { start: base + (match.index ?? 0), end: base + (match.index ?? 0) + match[0].length };
    units.push(
      negated
        ? { file, kind, strings: [one], darkStrings: [other], ternary }
        : { file, kind, strings: [other], darkStrings: [one], ternary },
    );
  }
  return source.replace(DARK_TERNARY, blank);
};

const script = (file: string, source: string, base: number, units: Unit[]): void => {
  for (const strings of grouped(darkTernaries(file, 'script', source, base, units), base))
    units.push({ file, kind: 'script', strings });
};

const tagEnd = (template: string, from: number): number => {
  let quote = '';
  let braces = 0;
  for (let at = from; at < template.length; at += 1) {
    const character = template[at];
    if (quote) {
      if (character === quote) quote = '';
    } else if (character === '"' || character === "'" || character === '`') quote = character;
    else if (character === '{') braces += 1;
    else if (character === '}') braces -= 1;
    else if (character === '>' && braces === 0) return at;
  }
  return template.length;
};

const attributeValues = (
  file: string,
  tag: string,
  base: number,
  units: Unit[],
): { strings: Literal[]; staticClass?: string } => {
  const strings: Literal[] = [];
  let staticClass: string | undefined;
  const expression = (value: string, at: number): Literal[] =>
    literals(darkTernaries(file, 'template', value, at, units), at).map(({ text, at: offset }) => ({
      text,
      at: offset,
    }));
  for (const match of tag.matchAll(CLASS_ATTRIBUTE)) {
    const start = (match.index ?? 0) + match[0].length;
    const open = tag[start];
    if (open === '"' || open === "'") {
      const value = tag.slice(start + 1, tag.indexOf(open, start + 1));
      if (match[1] === 'class') {
        strings.push({ text: value, at: base + start + 1 });
        staticClass = value;
      } else strings.push(...expression(value, base + start + 1));
    } else if (open === '{') {
      let depth = 0;
      let end = start;
      for (; end < tag.length; end += 1) {
        if (tag[end] === '{') depth += 1;
        if (tag[end] === '}' && --depth === 0) break;
      }
      strings.push(...expression(tag.slice(start + 1, end), base + start + 1));
    }
  }
  return { strings, staticClass };
};

const template = (file: string, source: string, units: Unit[]): void => {
  let at = source.indexOf('<');
  while (at !== -1) {
    if (/[A-Za-z]/.test(source[at + 1] ?? '')) {
      const end = tagEnd(source, at + 1);
      const { strings, staticClass } = attributeValues(file, source.slice(at, end), at, units);
      if (strings.length > 0) units.push({ file, kind: 'template', strings, staticClass });
      at = end;
    }
    at = source.indexOf('<', at + 1);
  }
};

const BLOCKS = /^---\n[\s\S]*?\n---|<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>/g;
const DELIMITERS = /^---|---$|^<script\b[^>]*>|<\/script>$/g;

export const unitsOf = (file: string, source: string): Unit[] => {
  const units: Unit[] = [];
  for (const match of source.matchAll(/@apply\s+([^;]+);/dg))
    units.push({ file, kind: 'apply', strings: [{ text: match[1], at: match.indices?.[1]?.[0] ?? 0 }] });
  if (file.endsWith('.css')) return units;
  if (file.endsWith('.ts')) {
    script(file, source, 0, units);
    return units;
  }
  for (const match of source.matchAll(BLOCKS)) {
    const [block] = match;
    if (!block.startsWith('<style')) script(file, block.replace(DELIMITERS, blank), match.index ?? 0, units);
  }
  template(file, source.replace(BLOCKS, blank), units);
  return units;
};

export const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory())
      return relative(ROOT, path).split(sep).join('/') === SKIPPED ? [] : sourceFiles(path);
    return SOURCE.test(entry) && !A_TEST.test(entry) ? [path] : [];
  });

export const countOf = ({ files }: Pick<Found, 'files'>): number =>
  Object.values(files).reduce((sum, count) => sum + count, 0);

const placed = ({ text, at }: Literal, dark: boolean): Placed[] =>
  [...text.matchAll(/\S+/g)].flatMap((match) => {
    const token = parse(dark ? `dark:${match[0]}` : match[0]);
    return token ? [{ ...token, raw: match[0], at: at + (match.index ?? 0) }] : [];
  });

/** The colour pairs on one element, binding or ternary, each with where its halves are written. */
export const pairsOf = (unit: Unit): Pair[] => {
  const pairs: Pair[] = [];
  const add = (light: Placed | undefined, dark: Placed | undefined): void => {
    pairs.push({ pair: [light?.bare, dark?.bare].filter(Boolean).join(' '), light, dark });
  };
  const pairUp = (tokens: readonly Placed[], leftover?: Placed[]): void => {
    const groups = new Map<string, { light: Placed[]; dark: Placed[] }>();
    for (const token of tokens) {
      const group = groups.get(token.key) ?? { light: [], dark: [] };
      (token.dark ? group.dark : group.light).push(token);
      groups.set(token.key, group);
    }
    for (const { light, dark } of groups.values()) {
      if (light.length === 1 && dark.length === 1) add(light[0], dark[0]);
      else if (leftover) leftover.push(...light, ...dark);
      else {
        for (const token of light) add(token, undefined);
        for (const token of dark) add(undefined, token);
      }
    }
  };

  if (unit.darkStrings) {
    pairUp([
      ...unit.strings.flatMap((literal) => placed(literal, false)),
      ...unit.darkStrings.flatMap((literal) => placed(literal, true)),
    ]);
    return pairs;
  }
  const leftover: Placed[] = [];
  for (const literal of unit.strings) pairUp(placed(literal, false), leftover);
  pairUp(leftover);
  return pairs;
};

export const inventoryOf = (sources: readonly { file: string; source: string }[]): Found[] => {
  const pairs = new Map<
    string,
    { light: string | null; dark: string | null; files: Record<string, number>; responsive: Set<string> }
  >();

  for (const { file, source } of sources)
    for (const unit of unitsOf(file, source))
      for (const { pair, light, dark } of pairsOf(unit)) {
        const entry = pairs.get(pair) ?? {
          light: light?.bare ?? null,
          dark: dark?.bare ?? null,
          files: {},
          responsive: new Set(),
        };
        entry.files[file] = (entry.files[file] ?? 0) + 1;
        for (const prefix of [...(light?.responsive ?? []), ...(dark?.responsive ?? [])]) entry.responsive.add(prefix);
        pairs.set(pair, entry);
      }

  return [...pairs.entries()]
    .map(([pair, { light, dark, files, responsive }]) => ({
      pair,
      light,
      dark,
      files: Object.fromEntries(Object.entries(files).sort(([one], [other]) => (one < other ? -1 : 1))),
      responsive: [...responsive].sort(),
    }))
    .sort((one, other) => countOf(other) - countOf(one) || (one.pair < other.pair ? -1 : 1));
};

export const treeSources = (): { file: string; source: string }[] =>
  SCANNED.flatMap((dir) => sourceFiles(join(ROOT, dir))).map((path) => ({
    file: relative(ROOT, path).split(sep).join('/'),
    source: readFileSync(path, 'utf8'),
  }));

export const inventory = (): { found: Found[]; interpolated: string[] } => {
  const sources = treeSources();
  const interpolated = sources.flatMap(({ file, source }) =>
    source
      .split('\n')
      .filter((line) => INTERPOLATED.test(line))
      .map((line) => `${file}: ${line.trim()}`),
  );
  return { found: inventoryOf(sources), interpolated };
};

const SELF_CHECKS: readonly { name: string; file: string; source: string; pairs: readonly string[] }[] = [
  {
    name: 'a dark ternary pairs its branches',
    file: 'a.ts',
    source: "const c = isDark ? 'bg-neutral-800' : 'bg-white';",
    pairs: ['bg-white dark:bg-neutral-800'],
  },
  {
    name: 'a negated dark ternary pairs its branches the other way round',
    file: 'a.ts',
    source: "const c = !isDark.value ? 'bg-white' : 'bg-neutral-800';",
    pairs: ['bg-white dark:bg-neutral-800'],
  },
  {
    name: 'literals in one array pair like a template binding',
    file: 'a.ts',
    source: "const c = ['p-2 text-neutral-700', 'dark:text-neutral-300'];",
    pairs: ['text-neutral-700 dark:text-neutral-300'],
  },
  {
    name: 'separate literals stay separate',
    file: 'a.ts',
    source: "const a = 'text-neutral-700';\nconst b = 'dark:text-neutral-300';",
    pairs: ['dark:text-neutral-300', 'text-neutral-700'],
  },
];

const selfCheckFailures = (): string[] =>
  SELF_CHECKS.flatMap(({ name, file, source, pairs }) => {
    const found = inventoryOf([{ file, source }])
      .map(({ pair }) => pair)
      .sort();
    return JSON.stringify(found) === JSON.stringify([...pairs].sort())
      ? []
      : [`self-check failed, ${name}: found ${JSON.stringify(found)}`];
  });

export interface Decision {
  readonly context: string | null;
  readonly target: string | null;
}

export interface Mapped extends Found, Decision {
  readonly count: number;
  readonly byFile?: Record<string, Decision>;
  readonly byElement?: readonly (Decision & { readonly file: string; readonly classes: string })[];
}

export interface ColourMap {
  readonly pairs: readonly Mapped[];
}

const same = (one: unknown, other: unknown): boolean => JSON.stringify(one) === JSON.stringify(other);

const unmapped = ({ context, target }: Decision): boolean => target === null && context !== 'exception';

const quotedOnce = (file: string, classes: string): boolean => {
  try {
    return readFileSync(join(ROOT, file), 'utf8').split(`"${classes}"`).length === 2;
  } catch {
    return false;
  }
};

const staleOverrides = (entry: Mapped): string[] => [
  ...Object.keys(entry.byFile ?? {})
    .filter((file) => !entry.files[file])
    .map((file) => `${entry.pair}: byFile ${file} no longer uses the pair`),
  ...(entry.byElement ?? [])
    .filter(({ file, classes }) => !entry.files[file] || !quotedOnce(file, classes))
    .map(({ file, classes }) => `${entry.pair}: byElement in ${file} matches no single element: "${classes}"`),
];

export const differences = (map: ColourMap, found: readonly Found[]): string[] => {
  const mapped = new Map(map.pairs.map((entry) => [entry.pair, entry]));
  const seen = new Set(found.map(({ pair }) => pair));
  const changed = (entry: Found): boolean => {
    const before = mapped.get(entry.pair);
    return (
      before !== undefined &&
      !same([before.light, before.dark, before.files, before.responsive], [entry.light, entry.dark, entry.files, entry.responsive]) // biome-ignore format: one comparison a line
    );
  };
  return [
    ...found
      .filter(({ pair }) => !mapped.has(pair))
      .map(({ pair, files }) => `not in the map: ${pair} (${Object.keys(files).join(', ')})`),
    ...map.pairs.filter(({ pair }) => !seen.has(pair)).map(({ pair }) => `no longer used: ${pair}`),
    ...found.filter(changed).map(({ pair }) => `usages changed: ${pair}`),
    ...map.pairs
      .filter((entry) => seen.has(entry.pair))
      .flatMap((entry) => [
        ...(unmapped(entry) ? [`unmapped, design has to map it: ${entry.pair}`] : []),
        ...Object.entries(entry.byFile ?? {})
          .filter(([, decision]) => unmapped(decision))
          .map(([file]) => `unmapped override, design has to map it: ${entry.pair} in ${file}`),
        ...staleOverrides(entry),
      ]),
  ];
};

const INVENTORIED = new Set(['pair', 'light', 'dark', 'count', 'files', 'responsive']);

const decisionOf = (entry: Mapped | undefined, found: Found): Record<string, unknown> => {
  if (!entry) return { context: null, target: null };
  const decision: Record<string, unknown> = Object.fromEntries(
    Object.entries(entry).filter(([key]) => !INVENTORIED.has(key)),
  );
  if (entry.byFile) {
    const byFile = Object.fromEntries(Object.entries(entry.byFile).filter(([file]) => found.files[file]));
    if (Object.keys(byFile).length > 0) decision.byFile = byFile;
    else delete decision.byFile;
  }
  if (entry.byElement) {
    const byElement = entry.byElement.filter(({ file, classes }) => found.files[file] && quotedOnce(file, classes));
    if (byElement.length > 0) decision.byElement = byElement;
    else delete decision.byElement;
  }
  return decision;
};

const describe = (entry: Mapped): string =>
  `${entry.pair} → ${JSON.stringify(entry.target)}${entry.byFile ? `, byFile ${JSON.stringify(entry.byFile)}` : ''}${entry.byElement ? `, byElement ${JSON.stringify(entry.byElement)}` : ''}`;

export const refreshed = (
  map: ColourMap,
  found: readonly Found[],
): { map: ColourMap; lost: string[]; kept: number } => {
  const mapped = new Map(map.pairs.map((entry) => [entry.pair, entry]));
  const seen = new Set(found.map(({ pair }) => pair));
  const removed = map.pairs.filter(({ pair }) => !seen.has(pair));
  const stale = found.flatMap((entry) => {
    const before = mapped.get(entry.pair);
    return before ? staleOverrides({ ...before, files: entry.files }) : [];
  });
  return {
    map: {
      ...map,
      pairs: found.map((entry) => ({
        pair: entry.pair,
        light: entry.light,
        dark: entry.dark,
        count: countOf(entry),
        ...decisionOf(mapped.get(entry.pair), entry),
        files: entry.files,
        responsive: entry.responsive,
      })) as Mapped[],
    },
    lost: [
      ...removed.filter((entry) => entry.target !== null || entry.byFile || entry.byElement).map((entry) => `removed ${describe(entry)}`), // biome-ignore format: one step a line
      ...stale.map((line) => `removed stale override ${line}`),
    ],
    kept: removed.filter((entry) => entry.target === null && !entry.byFile && !entry.byElement).length,
  };
};

if (import.meta.main) {
  const failures = selfCheckFailures();
  for (const line of failures) console.log(line);

  const { found, interpolated } = inventory();
  const map: ColourMap = JSON.parse(readFileSync(MAP, 'utf8'));
  const usages = found.reduce((sum, entry) => sum + countOf(entry), 0);
  const files = new Set(found.flatMap((entry) => Object.keys(entry.files))).size;
  console.log(`${found.length} pairs, ${usages} usages, ${files} files`);
  for (const line of interpolated) console.log(`built from a variable, so not inventoried: ${line}`);
  for (const { pair, files: where } of found.filter(({ light }) => light === null))
    console.log(`dark only, review that its light half is inherited: ${pair} (${Object.keys(where).join(', ')})`);

  if (process.argv.includes('--write')) {
    const { map: next, lost, kept } = refreshed(map, found);
    writeFileSync(MAP, `${JSON.stringify(next, null, 2)}\n`);
    execFileSync(join(ROOT, 'node_modules/.bin/biome'), ['format', '--write', MAP], { stdio: 'ignore' });
    console.log('rewrote scripts/pajamas/colourMap.json; a new pair has a null target until design maps it');
    if (kept > 0) console.log(`removed ${kept} unused unmapped pair(s)`);
    for (const line of lost) console.log(line);
    if (lost.length > 0) {
      console.log('a design decision was removed: restore it from git if the pair was renamed rather than dropped');
      process.exitCode = 1;
    }
  } else {
    const drift = differences(map, found);
    for (const line of drift) console.log(line);
    if (drift.length > 0)
      console.log('rerun with --write to refresh counts and add new pairs, then map each new pair with design');
    if (drift.length > 0 || failures.length > 0) process.exitCode = 1;
  }
  if (failures.length > 0) process.exitCode = 1;
}

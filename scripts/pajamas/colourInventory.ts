import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const MAP = join(ROOT, 'scripts/pajamas/colourMap.json');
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
  /\b(?:props\.)?is[A-Z]?[dD]ark(?:Mode)?(?:\.value)?\s*\?\s*(['"`])((?:(?!\1).)*)\1\s*:\s*(['"`])((?:(?!\3).)*)\3/g;
const CLASS_ATTRIBUTE = /(?:^|\s)(:class|v-bind:class|class:list|class)\s*=\s*/g;

interface Token {
  readonly bare: string;
  readonly key: string;
  readonly dark: boolean;
  readonly responsive: readonly string[];
}

interface Unit {
  readonly file: string;
  readonly strings: readonly string[];
  readonly darkStrings?: readonly string[];
}

export interface Found {
  readonly pair: string;
  readonly light: string | null;
  readonly dark: string | null;
  readonly files: Record<string, number>;
  readonly responsive: readonly string[];
}

const variantsOf = (token: string): string[] => {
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

const parse = (raw: string): Token | undefined => {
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

const literals = (source: string): string[] => {
  const found: string[] = [];
  let at = 0;
  while (at < source.length) {
    const character = source[at];
    if (character === '/' && source[at + 1] === '/') at = after(source, '\n', at);
    else if (character === '/' && source[at + 1] === '*') at = after(source, '*/', at + 2);
    else if (character === '"' || character === "'" || character === '`') {
      let end = at + 1;
      while (end < source.length && source[end] !== character) end += source[end] === '\\' ? 2 : 1;
      found.push(source.slice(at + 1, end));
      at = end + 1;
    } else at += 1;
  }
  return found;
};

const darkTernaries = (file: string, source: string, units: Unit[]): string => {
  for (const [, , dark, , light] of source.matchAll(DARK_TERNARY))
    units.push({ file, strings: [light], darkStrings: [dark] });
  return source.replace(DARK_TERNARY, '');
};

const script = (file: string, source: string, units: Unit[]): void => {
  for (const text of literals(darkTernaries(file, source, units))) units.push({ file, strings: [text] });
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

const attributeValues = (file: string, tag: string, units: Unit[]): string[] => {
  const strings: string[] = [];
  for (const match of tag.matchAll(CLASS_ATTRIBUTE)) {
    const start = (match.index ?? 0) + match[0].length;
    const open = tag[start];
    if (open === '"' || open === "'") {
      const value = tag.slice(start + 1, tag.indexOf(open, start + 1));
      if (match[1] === 'class') strings.push(value);
      else strings.push(...literals(darkTernaries(file, value, units)));
    } else if (open === '{') {
      let depth = 0;
      let end = start;
      for (; end < tag.length; end += 1) {
        if (tag[end] === '{') depth += 1;
        if (tag[end] === '}' && --depth === 0) break;
      }
      strings.push(...literals(darkTernaries(file, tag.slice(start + 1, end), units)));
    }
  }
  return strings;
};

const template = (file: string, source: string, units: Unit[]): void => {
  let at = source.indexOf('<');
  while (at !== -1) {
    if (/[A-Za-z]/.test(source[at + 1] ?? '')) {
      const end = tagEnd(source, at + 1);
      const strings = attributeValues(file, source.slice(at, end), units);
      if (strings.length > 0) units.push({ file, strings });
      at = end;
    }
    at = source.indexOf('<', at + 1);
  }
};

const BLOCKS = /^---\n[\s\S]*?\n---|<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>/g;

const unitsOf = (file: string, source: string): Unit[] => {
  const units: Unit[] = [];
  for (const [, applied] of source.matchAll(/@apply\s+([^;]+);/g)) units.push({ file, strings: [applied] });
  if (file.endsWith('.css')) return units;
  if (file.endsWith('.ts')) {
    script(file, source, units);
    return units;
  }
  for (const [block] of source.matchAll(BLOCKS))
    if (!block.startsWith('<style')) script(file, block.replace(/^---|---$|^<script\b[^>]*>|<\/script>$/g, ''), units);
  template(
    file,
    source.replace(BLOCKS, (block) => ' '.repeat(block.length)),
    units,
  );
  return units;
};

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory())
      return relative(ROOT, path).split(sep).join('/') === SKIPPED ? [] : sourceFiles(path);
    return SOURCE.test(entry) && !A_TEST.test(entry) ? [path] : [];
  });

export const inventory = (): { found: Found[]; interpolated: string[] } => {
  const pairs = new Map<
    string,
    { light: string | null; dark: string | null; files: Record<string, number>; responsive: Set<string> }
  >();
  const interpolated: string[] = [];

  const record = (light: Token | undefined, dark: Token | undefined, file: string): void => {
    const pair = [light?.bare, dark?.bare].filter(Boolean).join(' ');
    const entry = pairs.get(pair) ?? {
      light: light?.bare ?? null,
      dark: dark?.bare ?? null,
      files: {},
      responsive: new Set(),
    };
    entry.files[file] = (entry.files[file] ?? 0) + 1;
    for (const prefix of [...(light?.responsive ?? []), ...(dark?.responsive ?? [])]) entry.responsive.add(prefix);
    pairs.set(pair, entry);
  };

  const pairUp = (tokens: readonly Token[], file: string, leftover?: Token[]): void => {
    const groups = new Map<string, { light: Token[]; dark: Token[] }>();
    for (const token of tokens) {
      const group = groups.get(token.key) ?? { light: [], dark: [] };
      (token.dark ? group.dark : group.light).push(token);
      groups.set(token.key, group);
    }
    for (const { light, dark } of groups.values()) {
      if (light.length === 1 && dark.length === 1) record(light[0], dark[0], file);
      else if (leftover) leftover.push(...light, ...dark);
      else {
        for (const token of light) record(token, undefined, file);
        for (const token of dark) record(undefined, token, file);
      }
    }
  };

  for (const path of SCANNED.flatMap((dir) => sourceFiles(join(ROOT, dir)))) {
    const file = relative(ROOT, path).split(sep).join('/');
    for (const unit of unitsOf(file, readFileSync(path, 'utf8'))) {
      const tokensOf = (text: string, dark: boolean): Token[] => {
        if (INTERPOLATED.test(text)) interpolated.push(`${file}: ${text}`);
        return text
          .split(/\s+/)
          .map((raw) => parse(dark ? `dark:${raw}` : raw))
          .filter((token): token is Token => token !== undefined);
      };
      if (unit.darkStrings) {
        pairUp(
          [
            ...unit.strings.flatMap((text) => tokensOf(text, false)),
            ...unit.darkStrings.flatMap((text) => tokensOf(text, true)),
          ],
          file,
        );
        continue;
      }
      const leftover: Token[] = [];
      for (const text of unit.strings) pairUp(tokensOf(text, false), file, leftover);
      pairUp(leftover, file);
    }
  }

  const found = [...pairs.entries()].map(([pair, { light, dark, files, responsive }]) => ({
    pair,
    light,
    dark,
    files: Object.fromEntries(Object.entries(files).sort(([one], [other]) => (one < other ? -1 : 1))),
    responsive: [...responsive].sort(),
  }));
  return {
    found: found.sort((one, other) => countOf(other) - countOf(one) || (one.pair < other.pair ? -1 : 1)),
    interpolated,
  };
};

export const countOf = ({ files }: Pick<Found, 'files'>): number =>
  Object.values(files).reduce((sum, count) => sum + count, 0);

interface Mapped extends Found {
  readonly count: number;
  readonly context: string | null;
  readonly target: string | null;
}

interface ColourMap {
  readonly pairs: readonly Mapped[];
}

const same = (one: unknown, other: unknown): boolean => JSON.stringify(one) === JSON.stringify(other);

const differences = (map: ColourMap, found: readonly Found[]): string[] => {
  const mapped = new Map(map.pairs.map((entry) => [entry.pair, entry]));
  const seen = new Set(found.map(({ pair }) => pair));
  return [
    ...found
      .filter(({ pair }) => !mapped.has(pair))
      .map(({ pair, files }) => `not in the map: ${pair} (${Object.keys(files).join(', ')})`),
    ...map.pairs.filter(({ pair }) => !seen.has(pair)).map(({ pair }) => `no longer used: ${pair}`),
    ...found
      .filter((entry) => mapped.has(entry.pair) && !same(mapped.get(entry.pair)?.files, entry.files))
      .map(({ pair }) => `usages changed: ${pair}`),
  ];
};

const INVENTORIED = new Set(['pair', 'light', 'dark', 'count', 'files', 'responsive']);

const decisionOf = (entry: Mapped | undefined): Record<string, unknown> =>
  entry
    ? Object.fromEntries(Object.entries(entry).filter(([key]) => !INVENTORIED.has(key)))
    : { context: null, target: null };

const refreshed = (map: ColourMap, found: readonly Found[]): ColourMap => {
  const mapped = new Map(map.pairs.map((entry) => [entry.pair, entry]));
  return {
    ...map,
    pairs: found.map((entry) => ({
      pair: entry.pair,
      light: entry.light,
      dark: entry.dark,
      count: countOf(entry),
      ...decisionOf(mapped.get(entry.pair)),
      files: entry.files,
      responsive: entry.responsive,
    })) as Mapped[],
  };
};

if (import.meta.main) {
  const { found, interpolated } = inventory();
  const map: ColourMap = JSON.parse(readFileSync(MAP, 'utf8'));
  const usages = found.reduce((sum, entry) => sum + countOf(entry), 0);
  const files = new Set(found.flatMap((entry) => Object.keys(entry.files))).size;
  console.log(`${found.length} pairs, ${usages} usages, ${files} files`);
  for (const line of interpolated) console.log(`built from a variable, so not inventoried: ${line}`);

  if (process.argv.includes('--write')) {
    writeFileSync(MAP, `${JSON.stringify(refreshed(map, found), null, 2)}\n`);
    console.log('rewrote scripts/pajamas/colourMap.json; a new pair has a null target until design maps it');
  } else {
    const drift = differences(map, found);
    for (const line of drift) console.log(line);
    if (drift.length > 0) {
      console.log('rerun with --write to refresh counts and add new pairs, then map each new pair with design');
      process.exit(1);
    }
  }
}

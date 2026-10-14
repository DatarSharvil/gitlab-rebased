import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate, installedGitLabUi, loadTailwind } from '../../src/web/styles/glUtilities';
import {
  type ColourMap,
  differences,
  GITLAB_TOKEN,
  interpolatedIn,
  inventory,
  isResponsive,
  type Literal,
  MAP,
  type Mapped,
  type Placed,
  pairsOf,
  parse,
  refreshed,
  sourceFiles,
  type Unit,
  unitsOf,
  variantsOf,
} from './colourInventory';

const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const REPORT = join(ROOT, 'tmp/class-codemod.md');
const require = createRequire(import.meta.url);

const NEAREST_WITHIN = 0.25;

type Design = Awaited<ReturnType<typeof loadTailwind>>;

interface Rule {
  readonly canonical: string;
  readonly template: string;
  readonly numbers: readonly number[];
}

interface Candidate extends Rule {
  readonly name: string;
}

interface Moved {
  readonly file: string;
  readonly from: string;
  readonly to: string;
  readonly kind: 'nearest' | 'differs' | 'arbitrary' | 'left';
  readonly before?: string;
  readonly after?: string;
}

interface Rewritten {
  readonly source: string;
  readonly refusals: readonly string[];
  readonly moved: readonly Moved[];
}

interface Context {
  readonly design: Design;
  readonly variables: Record<string, string>;
  readonly index: Map<string, Candidate[]>;
  readonly map: ColourMap;
  readonly compiled: Map<string, string | null>;
}

const DECLARATION = /(--[\w-]+)\s*:\s*([^;{}]+);/g;
const NUMBER = /(?<![\w#.-])(-?(?:\d+\.?\d*|\.\d+))(rem|px|em|ms|s|%|vw|vh|dvh|svh|lvh|deg|fr)?(?![\w.%])/g;
const GL = /^-?gl-/;
const RING_WIDTH = /^(?:inset-)?ring(?:-offset)?(?:-\d+)?$/;

const variablesIn = (css: string): Record<string, string> =>
  Object.fromEntries([...css.matchAll(DECLARATION)].map(([, name, value]) => [name, value.trim()]));

const closing = (text: string, open: number): number => {
  let depth = 0;
  for (let at = open; at < text.length; at += 1) {
    if (text[at] === '(') depth += 1;
    if (text[at] === ')' && --depth === 0) return at;
  }
  return text.length;
};

const topLevelComma = (text: string): number => {
  let depth = 0;
  for (let at = 0; at < text.length; at += 1) {
    if (text[at] === '(') depth += 1;
    if (text[at] === ')') depth -= 1;
    if (text[at] === ',' && depth === 0) return at;
  }
  return -1;
};

const resolved = (value: string, variables: Record<string, string>, depth = 0): string => {
  if (depth > 20) return value;
  let out = '';
  let at = 0;
  for (let start = value.indexOf('var(', at); start !== -1; start = value.indexOf('var(', at)) {
    const end = closing(value, start + 3);
    const inner = value.slice(start + 4, end);
    const comma = topLevelComma(inner);
    const name = (comma === -1 ? inner : inner.slice(0, comma)).trim();
    const fallback = comma === -1 ? undefined : resolved(inner.slice(comma + 1).trim(), variables, depth + 1);
    const known = name.startsWith('--tw-') ? undefined : variables[name];
    out += value.slice(at, start);
    if (known !== undefined) out += resolved(known, variables, depth + 1);
    else if (fallback !== undefined && !name.startsWith('--tw-')) out += fallback;
    else out += `var(${name}${fallback === undefined ? '' : `, ${fallback}`})`;
    at = end + 1;
  }
  return out + value.slice(at);
};

const round = (value: number): string => String(Math.round(value * 10_000) / 10_000);

const inPixels = (value: string): string =>
  value.replace(NUMBER, (_, number: string, unit = '') => {
    if (unit === 'rem') return `${round(Number(number) * 16)}px`;
    if (unit === 's') return `${round(Number(number) * 1000)}ms`;
    return `${round(Number(number))}${unit}`;
  });

const evaluated = (expression: string): string | undefined => {
  const terms = expression.trim().split(/\s+/);
  const values: { number: number; unit: string }[] = [];
  const operators: string[] = [];
  for (const [at, term] of terms.entries()) {
    if (at % 2 === 1) {
      if (!['+', '-', '*', '/'].includes(term)) return undefined;
      operators.push(term);
      continue;
    }
    const match = /^(-?(?:\d+\.?\d*|\.\d+))([a-z%]*)$/.exec(term);
    if (!match) return undefined;
    values.push({ number: Number(match[1]), unit: match[2] });
  }
  if (values.length !== operators.length + 1) return undefined;

  const apply = (one: { number: number; unit: string }, operator: string, other: { number: number; unit: string }) => {
    if (operator === '*' && (!one.unit || !other.unit))
      return { number: one.number * other.number, unit: one.unit || other.unit };
    if (operator === '/' && !other.unit && other.number !== 0)
      return { number: one.number / other.number, unit: one.unit };
    if ((operator === '+' || operator === '-') && (one.unit === other.unit || !one.number || !other.number))
      return {
        number: operator === '+' ? one.number + other.number : one.number - other.number,
        unit: one.unit || other.unit,
      };
    return undefined;
  };
  const pass = (wanted: readonly string[]): boolean => {
    for (let at = 0; at < operators.length; ) {
      if (!wanted.includes(operators[at])) {
        at += 1;
        continue;
      }
      const result = apply(values[at], operators[at], values[at + 1]);
      if (!result) return false;
      values.splice(at, 2, result);
      operators.splice(at, 1);
    }
    return true;
  };
  if (!pass(['*', '/']) || !pass(['+', '-'])) return undefined;
  return `${round(values[0].number)}${values[0].unit}`;
};

const simplified = (value: string): string => {
  const held: string[] = [];
  let current = value;
  for (;;) {
    const next = current.replace(/calc\(([^()]*)\)/g, (whole, expression: string) => {
      const result = evaluated(expression);
      if (result !== undefined) return result;
      held.push(whole);
      return `⟦${held.length - 1}⟧`;
    });
    if (next === current) break;
    current = next;
  }
  while (current.includes('⟦')) current = current.replace(/⟦(\d+)⟧/g, (_, at) => held[Number(at)]);
  return current;
};

const normalised = (value: string, variables: Record<string, string>): string =>
  inPixels(simplified(inPixels(resolved(value, variables))));

const ruleOf = (lines: readonly string[]): Rule => {
  const canonical = lines.join('\n');
  const numbers: number[] = [];
  const template = canonical.replace(NUMBER, (_, number: string, unit = '') => {
    numbers.push(Number(number));
    return `#${unit}`;
  });
  return { canonical, template, numbers };
};

const linesOf = (css: string, variables: Record<string, string>): string[] => {
  const [rule] = css.split(/\n(?=@property)/);
  const lines = rule
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length > 0) lines[0] = lines[0].replace(/\.(?:\\.|[\w-])+/, '&');
  const reads = (property: string) => lines.some((line) => line.includes(`var(${property}`));
  return lines.flatMap((line) => {
    const declaration = /^(--[\w-]+|[a-z-]+)\s*:\s*(.*);$/.exec(line);
    if (!declaration) return [line];
    const [, property, value] = declaration;
    if (property.startsWith('--tw-') && !reads(property)) return [];
    const fraction =
      property === 'opacity'
        ? value.replace(/^(\d+\.?\d*)%$/, (_, percent: string) => round(Number(percent) / 100))
        : value;
    return [`${property}: ${normalised(fraction, variables)};`];
  });
};

const compile = (context: Context, name: string): string | null => {
  if (!context.compiled.has(name)) context.compiled.set(name, context.design.candidatesToCss([name])[0] ?? null);
  return context.compiled.get(name) ?? null;
};

const isNumeric = (name: string): boolean => /-\d+(?:-|$)/.test(name);

// GitLab numbers its line heights by their size, and names its other steps.
const preferred =
  (sameName: string, among: readonly Candidate[] = []) =>
  (one: Candidate, other: Candidate): number => {
    const bare = (candidate: Candidate) => among.some(({ name }) => name.startsWith(`${candidate.name}-`));
    const named = (candidate: Candidate) =>
      candidate.name.startsWith('gl-leading-') ? !isNumeric(candidate.name) : isNumeric(candidate.name);
    return (
      Number(other.name === sameName) - Number(one.name === sameName) ||
      Number(bare(one)) - Number(bare(other)) ||
      Number(named(one)) - Number(named(other)) ||
      (one.name < other.name ? -1 : 1)
    );
  };

const distance = (one: readonly number[], other: readonly number[]): number =>
  Math.max(...one.map((number, at) => Math.abs(number - other[at])));

const relativeDistance = (one: readonly number[], other: readonly number[]): number =>
  Math.max(...one.map((number, at) => Math.abs(number - other[at]) / Math.max(Math.abs(number), 1e-9)));

/** GitLab's names for stock utilities whose values differ from GitLab's past matching. */
const RENAMED: Record<string, string> = {
  'font-mono': 'gl-font-monospace',
  'shadow-xl': 'gl-shadow-lg',
  'ease-in': 'gl-ease',
  'ease-out': 'gl-ease',
  'ease-in-out': 'gl-ease',
  ...Object.fromEntries(
    ['t', 'tr', 'r', 'br', 'b', 'bl', 'l', 'tl'].map((side) => [`bg-gradient-to-${side}`, `gl-bg-linear-to-${side}`]),
  ),
};

type Matched =
  | { readonly kind: 'exact' | 'nearest' | 'differs' | 'arbitrary'; readonly name: string; readonly after: string }
  | { readonly kind: 'none' };

const arbitraryValue = (numbers: readonly number[], template: string): string | undefined => {
  if (numbers.length !== 1) return undefined;
  const unit = /#([a-z%]*)/.exec(template)?.[1] ?? '';
  const number = Math.abs(numbers[0]);
  return unit === 'px' ? `${round(number / 16)}rem` : `${round(number)}${unit}`;
};

const asArbitrary = (context: Context, utility: string, rule: Rule): Matched => {
  const value = arbitraryValue(rule.numbers, rule.template);
  if (value === undefined) return { kind: 'none' };
  const roots = [...context.design.parseCandidate(utility)].flatMap((candidate) =>
    'root' in candidate ? [candidate.root] : [],
  );
  for (const root of roots) {
    const name = root.startsWith('-') ? `-gl-${root.slice(1)}-[${value}]` : `gl-${root}-[${value}]`;
    const css = compile(context, name);
    if (css && ruleOf(linesOf(css, context.variables)).canonical === rule.canonical)
      return { kind: 'arbitrary', name, after: rule.canonical };
  }
  return { kind: 'none' };
};

const matched = (context: Context, utility: string, rule: Rule, sameName: string): Matched => {
  const own = sameName && !utility.includes('[') && compile(context, sameName);
  if (own && ruleOf(linesOf(own, context.variables)).canonical === rule.canonical)
    return { kind: 'exact', name: sameName, after: rule.canonical };
  const candidates = context.index.get(rule.template) ?? [];
  const exact = candidates.filter(({ numbers }) => distance(numbers, rule.numbers) < 0.01);
  exact.sort(preferred(sameName, exact));
  if (exact.length > 0) return { kind: 'exact', name: exact[0].name, after: exact[0].canonical };

  if (rule.numbers.length > 0 && candidates.length > 0) {
    const [nearest] = [...candidates].sort(
      (one, other) =>
        distance(one.numbers, rule.numbers) - distance(other.numbers, rule.numbers) ||
        Number(other.name === sameName) - Number(one.name === sameName) ||
        one.numbers[0] - other.numbers[0] ||
        preferred(sameName)(one, other),
    );
    const nearby = { kind: 'nearest', name: nearest.name, after: nearest.canonical } as const;
    if (relativeDistance(rule.numbers, nearest.numbers) <= NEAREST_WITHIN) return nearby;
    const kept = asArbitrary(context, utility, rule);
    return kept.kind === 'none' ? nearby : kept;
  }

  const name = RENAMED[utility] ?? sameName;
  const css = compile(context, name);
  if (css) return { kind: 'differs', name, after: ruleOf(linesOf(css, context.variables)).canonical };
  return asArbitrary(context, utility, rule);
};

/** A font size's own line height, which Tailwind 4 sets beside it and GitLab leaves to a `gl-leading-*`. */
const splitLeading = (lines: readonly string[]): { size: string[]; leading?: string[] } => {
  const size = lines.find((line) => line.startsWith('font-size: '));
  const leading = lines.find((line) => line.startsWith('line-height: var(--tw-leading, '));
  if (!size || !leading) return { size: [...lines] };
  const fallback = leading.slice('line-height: var(--tw-leading, '.length, -');'.length);
  const sizeInPixels = Number(/^font-size: (-?[\d.]+)px;$/.exec(size)?.[1]);
  const ratio = /^-?[\d.]+$/.test(fallback) ? Number(fallback) : undefined;
  const height = ratio === undefined ? fallback : ratio === 1 ? '1' : `${round(ratio * sizeInPixels)}px`;
  return {
    size: lines.filter((line) => line !== leading),
    leading: [lines[0], `line-height: ${height};`, lines.at(-1) ?? '}'],
  };
};

interface Converted {
  readonly classes: readonly string[];
  readonly moved: readonly Omit<Moved, 'file'>[];
  readonly refusal?: string;
}

const unchanged = (raw: string): Converted => ({ classes: [raw], moved: [] });

const converted = (context: Context, raw: string, hasLeading: boolean): Converted => {
  const parts = variantsOf(raw);
  const written = parts.pop() ?? '';
  const important = /^!|!$/.exec(written)?.[0] ?? '';
  const utility = written.replace(/^!|!$/g, '');
  if (GL.test(utility) || GITLAB_TOKEN.test(utility) || RING_WIDTH.test(utility)) return unchanged(raw);
  const css = compile(context, utility);
  if (!css) return unchanged(raw);
  if (parts.includes('dark'))
    return { ...unchanged(raw), refusal: `${raw} is a dark: variant the colour map has no pair for` };

  const prefix = parts.length > 0 ? `${parts.join(':')}:` : '';
  const asWritten = (name: string) =>
    important && written.startsWith('!') ? `${prefix}!${name}` : `${prefix}${name}${important}`;
  const sameName = utility.startsWith('-') ? `-gl-${utility.slice(1)}` : `gl-${utility}`;
  const { size, leading } = splitLeading(linesOf(css, context.variables));

  const classes: string[] = [];
  const moved: Omit<Moved, 'file'>[] = [];
  for (const [lines, ownName] of [
    [size, sameName],
    ...(leading && !hasLeading ? [[leading, ''] as const] : []),
  ] as const) {
    const rule = ruleOf(lines);
    const match = matched(context, utility, rule, ownName);
    if (match.kind === 'none')
      return { ...unchanged(raw), refusal: `${raw} has no GitLab utility with its value: ${rule.canonical}` };
    classes.push(asWritten(match.name));
    if (match.kind !== 'exact')
      moved.push({
        from: raw,
        to: asWritten(match.name),
        kind: match.kind,
        before: rule.canonical,
        after: match.after,
      });
  }
  return { classes, moved };
};

const decisionFor = (entry: Mapped, unit: Unit) =>
  entry.byElement?.find(
    (element) =>
      element.file === unit.file &&
      [...unit.strings, ...(unit.darkStrings ?? [])].some(({ text }) => text === element.classes),
  ) ??
  entry.byFile?.[unit.file] ??
  entry;

const withResponsive = (target: string, token: Placed): string[] => {
  const prefix = token.responsive.length > 0 ? `${token.responsive.join(':')}:` : '';
  return target
    .split(/\s+/)
    .filter(Boolean)
    .map((name) => `${prefix}${name}`);
};

const bareOf = (raw: string): string =>
  variantsOf(raw)
    .filter((part) => !isResponsive(part))
    .join(':');

const UTILITY_SHAPED = /[:[\-\d]/;

interface Planned {
  readonly replacements: Map<number, readonly string[]>;
  readonly refusals: string[];
  readonly moved: Omit<Moved, 'file'>[];
}

const planned = (context: Context, unit: Unit): Planned => {
  const replacements = new Map<number, readonly string[]>();
  const refusals: string[] = [];
  const moved: Omit<Moved, 'file'>[] = [];
  const mapped = new Map(context.map.pairs.map((entry) => [entry.pair, entry]));
  const removed = new Set<string>();

  for (const { pair, light, dark } of pairsOf(unit)) {
    const entry = mapped.get(pair);
    if (!entry) {
      refusals.push(`${pair} is not in the colour map; run colourInventory.ts and have design map it`);
      continue;
    }
    const decision = decisionFor(entry, unit);
    if (decision.target === null) {
      if (decision.context !== 'exception') refusals.push(`${pair} has no target in the colour map`);
      continue;
    }
    const [kept, dropped] = light ? [light, dark] : [dark, undefined];
    if (kept) replacements.set(kept.at, withResponsive(decision.target, kept));
    if (dropped) replacements.set(dropped.at, unit.ternary ? withResponsive(decision.target, dropped) : []);
    for (const name of decision.removes ?? entry.removes ?? []) removed.add(name);
  }

  const literals = [...unit.strings, ...(unit.darkStrings ?? [])];
  const tokens = literals.flatMap(({ text, at }) =>
    [...text.matchAll(/\S+/g)].map((match) => ({ raw: match[0], at: at + (match.index ?? 0) })),
  );
  const hasLeading = tokens.some(({ raw }) => /^-?(gl-)?leading-/.test(variantsOf(raw).at(-1) ?? ''));
  for (const { raw, at } of tokens) {
    if (replacements.has(at)) continue;
    if (removed.has(bareOf(raw))) {
      replacements.set(at, []);
      continue;
    }
    if (parse(raw)) continue;
    const conversion = converted(context, raw, hasLeading);
    if (conversion.refusal) refusals.push(conversion.refusal);
    if (conversion.classes.join(' ') !== raw) replacements.set(at, conversion.classes);
    moved.push(...conversion.moved);
  }
  return { replacements, refusals, moved };
};

const rebuilt = ({ text, at }: Literal, replacements: Map<number, readonly string[]>): string => {
  const names = [...text.matchAll(/\S+/g)].flatMap((match) => {
    const replaced = replacements.get(at + (match.index ?? 0));
    return replaced ?? [match[0]];
  });
  const [lead] = /^\s*/.exec(text) ?? [''];
  const [trail] = /\s*$/.exec(text) ?? [''];
  return `${lead}${[...new Set(names)].join(' ')}${trail}`;
};

const readsAsClasses = (context: Context, { text }: Literal): boolean => {
  const words = text.split(/\s+/).filter(Boolean);
  const classLike = (word: string) => GL.test(word) || parse(word) !== undefined || compile(context, word) !== null;
  return (
    words.length > 0 &&
    words.every(
      (word) => parse(word) !== undefined || classLike(variantsOf(word).at(-1)?.replace(/^!|!$/g, '') ?? ''),
    ) &&
    (words.length > 1 || UTILITY_SHAPED.test(words[0]) || parse(words[0]) !== undefined)
  );
};

const rewriteSource = (context: Context, file: string, source: string): Rewritten => {
  const refusals = interpolatedIn(source).map((line) => `${file}: a class built from a variable: ${line}`);
  const moved: Moved[] = [];
  const edits: { start: number; end: number; text: string }[] = [];

  for (const found of unitsOf(file, source)) {
    let unit = found;
    if (
      unit.kind === 'script' &&
      unit.darkStrings &&
      ![...unit.strings, ...unit.darkStrings].some((literal) => readsAsClasses(context, literal))
    )
      continue;
    if (unit.kind === 'script' && !unit.darkStrings) {
      const asClasses = unit.strings.filter((literal) => readsAsClasses(context, literal));
      for (const literal of unit.strings)
        if (!asClasses.includes(literal) && /^\S+$/.test(literal.text) && compile(context, literal.text))
          moved.push({ file, from: literal.text, to: literal.text, kind: 'left' });
      if (asClasses.length === 0) continue;
      unit = { ...unit, strings: asClasses };
    }
    const plan = planned(context, unit);
    refusals.push(...plan.refusals.map((refusal) => `${file}: ${refusal}`));
    moved.push(...plan.moved.map((entry) => ({ ...entry, file })));

    if (unit.ternary && unit.darkStrings) {
      if (/(?:&&|\|\||[!=<>]=|[-+*/%<>!])\s*$/.test(source.slice(0, unit.ternary.start))) {
        refusals.push(
          `${file}: a dark ternary inside a larger condition, which only a hand rewrite keeps meaning the same`,
        );
        continue;
      }
      const [light] = unit.strings.map((literal) => rebuilt(literal, plan.replacements).trim());
      const [dark] = unit.darkStrings.map((literal) => rebuilt(literal, plan.replacements).trim());
      if (light !== dark) {
        refusals.push(`${file}: a dark ternary whose branches still differ once mapped: "${light}" and "${dark}"`);
        continue;
      }
      const quote = source[unit.strings[0].at - 1];
      edits.push({ start: unit.ternary.start, end: unit.ternary.end, text: `${quote}${light}${quote}` });
      continue;
    }
    for (const literal of unit.strings) {
      const text = rebuilt(literal, plan.replacements);
      if (text !== literal.text) edits.push({ start: literal.at, end: literal.at + literal.text.length, text });
    }
  }

  let rewritten = source;
  for (const { start, end, text } of edits.sort((one, other) => other.start - one.start))
    rewritten = rewritten.slice(0, start) + text + rewritten.slice(end);
  return { source: rewritten, refusals, moved };
};

const contextFor = async (map: ColourMap): Promise<Context> => {
  const generated = await generate(installedGitLabUi());
  const design = await loadTailwind(generated);
  const variables = {
    ...variablesIn(readFileSync(require.resolve('tailwindcss/theme.css'), 'utf8')),
    ...variablesIn(readFileSync(join(ROOT, 'src/web/styles/theme.css'), 'utf8')),
    ...variablesIn(readFileSync(join(installedGitLabUi(), 'src/tokens/build/css/tokens.css'), 'utf8')),
    ...variablesIn(generated),
  };
  const context: Context = { design, variables, index: new Map(), map, compiled: new Map() };
  const names = design
    .getClassList()
    .map(([name]) => name)
    .filter((name) => GL.test(name));
  for (const [at, css] of design.candidatesToCss(names).entries()) {
    if (!css) continue;
    const name = names[at];
    context.compiled.set(name, css);
    const rule = ruleOf(linesOf(css, variables));
    context.index.set(rule.template, [...(context.index.get(rule.template) ?? []), { ...rule, name }]);
  }
  return context;
};

const SELF_CHECKS: readonly { name: string; file: string; source: string; becomes?: string; refuses?: boolean }[] = [
  {
    name: 'spacing takes the GitLab step of the same size, variants kept',
    file: 'a.vue',
    source: '<div class="p-4 md:mt-2 hover:-translate-y-1"></div>',
    becomes: '<div class="gl-p-5 md:gl-mt-3 hover:-gl-translate-y-2"></div>',
  },
  {
    name: 'a font size brings the line height Tailwind gave it, unless the element sets one',
    file: 'a.vue',
    source: '<p class="text-sm font-medium"></p><p class="text-xs leading-none"></p>',
    becomes: '<p class="gl-text-base gl-leading-20 gl-font-semibold"></p><p class="gl-text-sm gl-leading-none"></p>',
  },
  {
    name: 'a value GitLab names and numbers takes the name, a line height the number, never a bare utility',
    file: 'a.vue',
    source: '<p class="text-xs duration-200"></p>',
    becomes: '<p class="gl-text-sm gl-leading-16 gl-duration-medium"></p>',
  },
  {
    name: 'a target that reads a GitLab token is GitLab’s already',
    file: 'a.vue',
    source: '<a class="text-(--gl-button-confirm-primary-foreground-color-default) gl-p-5"></a>',
    becomes: '<a class="text-(--gl-button-confirm-primary-foreground-color-default) gl-p-5"></a>',
  },
  {
    name: 'a fraction GitLab has under the same name keeps it, however far the nearest step',
    file: 'a.vue',
    source: '<div class="-translate-y-1/2 w-1/3"></div>',
    becomes: '<div class="-gl-translate-y-1/2 gl-w-1/3"></div>',
  },
  {
    name: 'a font size whose line height is 1 takes the unitless line height',
    file: 'a.vue',
    source: '<p class="text-8xl"></p>',
    becomes: '<p class="gl-text-[6rem] gl-leading-1"></p>',
  },
  {
    name: 'a gradient direction takes GitLab’s name for it',
    file: 'a.vue',
    source: '<div class="bg-gradient-to-br from-(--gl-color-brand-purple-02p)"></div>',
    becomes: '<div class="gl-bg-linear-to-br from-(--gl-color-brand-purple-02p)"></div>',
  },
  {
    name: 'a colour pair takes its target and loses its dark: half',
    file: 'a.vue',
    source: '<div class="flex bg-white dark:bg-neutral-950"></div>',
    becomes: '<div class="gl-flex gl-bg-default"></div>',
  },
  {
    name: 'a ring that becomes gl-focus takes the widths and offsets beside it',
    file: 'a.vue',
    source:
      '<button class="focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950"></button>',
    becomes: '<button class="focus-visible:gl-focus"></button>',
  },
  {
    name: 'a value with no GitLab step goes to the nearest one',
    file: 'a.vue',
    source: '<div class="h-[400px] font-bold"></div>',
    becomes: '<div class="gl-h-48 gl-font-bold"></div>',
  },
  {
    name: 'a value no GitLab step comes near is kept as written',
    file: 'a.vue',
    source: '<div class="max-w-screen-2xl"></div>',
    becomes: '<div class="gl-max-w-[96rem]"></div>',
  },
  {
    name: 'a value nothing in GitLab takes as written goes to the nearest step however far',
    file: 'a.vue',
    source: '<div class="rounded-md font-mono"></div>',
    becomes: '<div class="gl-rounded-md gl-font-monospace"></div>',
  },
  {
    name: 'a full opacity takes the GitLab step of the same value',
    file: 'a.vue',
    source: '<div class="opacity-100 hover:opacity-0"></div>',
    becomes: '<div class="gl-opacity-10 hover:gl-opacity-0"></div>',
  },
  {
    name: 'shadow-xl takes the largest GitLab shadow',
    file: 'a.vue',
    source: '<div class="shadow-xl"></div>',
    becomes: '<div class="gl-shadow-lg"></div>',
  },
  {
    name: 'a ring width, which GitLab has no family for, is kept beside its token colour',
    file: 'a.vue',
    source: '<img class="ring-1 ring-offset-2 inset-ring ring-(--gl-avatar-border-color-default)">',
    becomes: '<img class="ring-1 ring-offset-2 inset-ring ring-(--gl-avatar-border-color-default)">',
  },
  {
    name: 'an easing curve takes the GitLab ease',
    file: 'a.vue',
    source: '<p class="ease-in"></p><p class="ease-out"></p><p class="ease-in-out"></p>',
    becomes: '<p class="gl-ease"></p><p class="gl-ease"></p><p class="gl-ease"></p>',
  },
  {
    name: 'a Vue transition class attribute is rewritten as a class list',
    file: 'a.vue',
    source: '<Transition enter-active-class="p-4 opacity-100" leave-to-class="opacity-0"></Transition>',
    becomes: '<Transition enter-active-class="gl-p-5 gl-opacity-10" leave-to-class="gl-opacity-0"></Transition>',
  },
  {
    name: 'classes of our own and GitLab utilities are left alone',
    file: 'a.vue',
    source: '<div class="stat-card group gl-p-5"></div>',
    becomes: '<div class="stat-card group gl-p-5"></div>',
  },
  {
    name: 'a dark ternary whose branches agree once mapped becomes one string',
    file: 'a.vue',
    source: `<div :class="isDark ? 'bg-neutral-950 p-4' : 'bg-white p-4'"></div>`,
    becomes: `<div :class="'gl-bg-default gl-p-5'"></div>`,
  },
  {
    name: 'a dark ternary inside a larger condition is refused',
    file: 'a.ts',
    source: "const c = open && isDark ? 'bg-neutral-950' : 'bg-white';",
    refuses: true,
  },
  {
    name: 'a dark ternary of chart colours is left alone',
    file: 'a.ts',
    source: "const label = { color: isDark.value ? '#ffffff' : '#000000' };",
    becomes: "const label = { color: isDark.value ? '#ffffff' : '#000000' };",
  },
  {
    name: 'a script literal is rewritten only where it can be nothing but classes',
    file: 'a.ts',
    source: "const a = 'hidden';\nconst b = ['p-4 flex'];",
    becomes: "const a = 'hidden';\nconst b = ['gl-p-5 gl-flex'];",
  },
  {
    name: 'a colour pair missing from the map is refused',
    file: 'a.vue',
    source: '<div class="bg-lime-300 dark:bg-lime-800"></div>',
    refuses: true,
  },
  {
    name: 'a dark: variant on anything but a mapped colour is refused',
    file: 'a.vue',
    source: '<div class="dark:opacity-50"></div>',
    refuses: true,
  },
];

const checked = (pair: string, target: string, removes?: readonly string[]): Mapped => {
  const [light, dark = null] = pair.split(' ');
  return { pair, light, dark, files: {}, responsive: [], count: 0, context: 'surface', target, removes };
};

const SELF_CHECK_MAP: ColourMap = {
  pairs: [
    checked('bg-white dark:bg-neutral-950', 'gl-bg-default'),
    checked('focus:ring-blue-500', 'focus-visible:gl-focus', [
      'focus:ring-2',
      'focus:ring-offset-2',
      'focus:outline-none',
    ]),
    checked('focus:ring-offset-white dark:focus:ring-offset-neutral-950', ''),
  ],
};

const selfCheckFailures = (context: Context): string[] =>
  SELF_CHECKS.flatMap(({ name, file, source, becomes, refuses }) => {
    const once = rewriteSource({ ...context, map: SELF_CHECK_MAP }, file, source);
    const twice = rewriteSource({ ...context, map: SELF_CHECK_MAP }, file, once.source);
    const failures: string[] = [];
    if (refuses && once.refusals.length === 0) failures.push('refused nothing');
    if (!refuses && once.refusals.length > 0) failures.push(`refused: ${once.refusals.join('; ')}`);
    if (becomes !== undefined && once.source !== becomes) failures.push(`wrote ${JSON.stringify(once.source)}`);
    if (refuses && once.source !== source) failures.push('rewrote what it refused');
    if (twice.source !== once.source || twice.moved.some(({ kind }) => kind !== 'left'))
      failures.push(`changed its own output: ${JSON.stringify(twice.source)}`);
    return failures.map((failure) => `self-check failed, ${name}: ${failure}`);
  });

const reportOf = (moved: readonly Moved[]): string => {
  const sections: [Moved['kind'], string][] = [
    ['nearest', 'Moved to the nearest GitLab step'],
    ['arbitrary', `No GitLab step within ${NEAREST_WITHIN * 100}%, value kept as written`],
    ['differs', 'GitLab’s utility of the same name has a different value'],
    ['left', 'Left as written: a single word in a script that may not be a class'],
  ];
  const rows = new Map<string, Moved & { count: number }>();
  for (const entry of moved) {
    const key = [entry.kind, entry.file, entry.from, entry.to].join('\u0000');
    const row = rows.get(key);
    rows.set(key, { ...entry, count: (row?.count ?? 0) + 1 });
  }
  const cell = (text = '') => text.replace(/\n/g, ' ').replace(/\|/g, '\\|');
  return sections
    .flatMap(([kind, title]) => {
      const kept = [...rows.values()].filter((row) => row.kind === kind);
      if (kept.length === 0) return [];
      return [
        `### ${title}`,
        '',
        '| File | Was | Now | Times | Value before | Value after |',
        '| --- | --- | --- | --- | --- | --- |',
        ...kept.map(
          (row) =>
            `| ${row.file} | \`${row.from}\` | \`${row.to}\` | ${row.count} | ${cell(row.before)} | ${cell(row.after)} |`,
        ),
        '',
      ];
    })
    .join('\n');
};

const filesUnder = (paths: readonly string[]): string[] =>
  paths.flatMap((path) => {
    const absolute = resolve(ROOT, path);
    return statSync(absolute).isDirectory() ? sourceFiles(absolute) : [absolute];
  });

if (import.meta.main) {
  const write = process.argv.includes('--write');
  const paths = process.argv.slice(2).filter((argument) => !argument.startsWith('--'));
  const map: ColourMap = JSON.parse(readFileSync(MAP, 'utf8'));
  const context = await contextFor(map);

  const failures = selfCheckFailures(context);
  const drift = differences(map, inventory().found);
  for (const line of [...failures, ...drift]) console.log(line);
  if (drift.length > 0) console.log('the colour map does not match the tree: run colourInventory.ts first');
  if (paths.length === 0) console.log('Name the directories or files to rewrite, then --write to write them');
  if (failures.length > 0 || drift.length > 0 || paths.length === 0) process.exit(1);

  const results = filesUnder(paths).map((path) => {
    const file = relative(ROOT, path).split(sep).join('/');
    const source = readFileSync(path, 'utf8');
    return { path, file, original: source, ...rewriteSource(context, file, source) };
  });
  const refusals = results.flatMap(({ refusals: refused }) => refused);
  for (const refusal of refusals) console.log(`refused: ${refusal}`);
  if (refusals.length > 0) {
    console.log('nothing written: map or rewrite each refused class by hand, then run this again');
    process.exit(1);
  }

  const changed = results.filter(({ original, source }) => source !== original);
  const report = reportOf(results.flatMap(({ moved }) => moved));
  mkdirSync(dirname(REPORT), { recursive: true });
  writeFileSync(REPORT, report);
  console.log(report);
  console.log(`${changed.length} of ${results.length} files ${write ? 'rewritten' : 'would change'}; report in tmp/`);
  if (!write) process.exit(0);

  for (const { path, source } of changed) writeFileSync(path, source);
  const formatted = changed.map(({ path }) => path);
  const markup = formatted.filter((path) => /\.(vue|astro)$/.test(path));
  const scripts = formatted.filter((path) => /\.(ts|css)$/.test(path));
  if (markup.length > 0) execFileSync(join(ROOT, 'node_modules/.bin/prettier'), ['--write', ...markup]);
  if (scripts.length > 0) execFileSync(join(ROOT, 'node_modules/.bin/biome'), ['format', '--write', ...scripts]);

  const { map: next, lost } = refreshed(map, inventory().found);
  writeFileSync(MAP, `${JSON.stringify(next, null, 2)}\n`);
  execFileSync(join(ROOT, 'node_modules/.bin/biome'), ['format', '--write', MAP], { stdio: 'ignore' });
  for (const line of lost) console.log(`applied, so no longer in the colour map: ${line}`);
}

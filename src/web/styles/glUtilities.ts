import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import type { AstroIntegration } from 'astro';
import { __unstable__loadDesignSystem } from 'tailwindcss';

type Scale = Record<string, string>;
type Nested = { [key: string]: string | string[] | Nested };
type Rules = Record<string, string | string[] | Nested>;

const require = createRequire(import.meta.url);

export const GENERATED = 'tmp/gl-utilities.css';

const flatten = (scale: Nested, prefix = ''): Scale =>
  Object.fromEntries(
    Object.entries(scale).flatMap(([key, value]) => {
      const name = key === 'DEFAULT' ? prefix.replace(/-$/, '') : `${prefix}${key}`;
      if (typeof value === 'object' && !Array.isArray(value)) return Object.entries(flatten(value, `${name}-`));
      return [[name, Array.isArray(value) ? value[0] : value]];
    }),
  );

const SPACING_PROPERTIES: Record<string, string[]> = {
  m: ['margin'],
  mx: ['margin-inline'],
  my: ['margin-block'],
  mt: ['margin-top'],
  mr: ['margin-right'],
  mb: ['margin-bottom'],
  ml: ['margin-left'],
  p: ['padding'],
  px: ['padding-inline'],
  py: ['padding-block'],
  pt: ['padding-top'],
  pr: ['padding-right'],
  pb: ['padding-bottom'],
  pl: ['padding-left'],
  gap: ['gap'],
  'gap-x': ['column-gap'],
  'gap-y': ['row-gap'],
  inset: ['inset'],
  'inset-x': ['inset-inline'],
  'inset-y': ['inset-block'],
  top: ['top'],
  right: ['right'],
  bottom: ['bottom'],
  left: ['left'],
  w: ['width'],
  h: ['height'],
  'min-w': ['min-width'],
  'min-h': ['min-height'],
  'max-w': ['max-width'],
  'max-h': ['max-height'],
  basis: ['flex-basis'],
};
const NEGATABLE = /^(m[xytrbl]?|inset(-[xy])?|top|right|bottom|left|translate-[xy])$/;

const COLOR_PROPERTIES: Record<string, [string, string]> = {
  bg: ['backgroundColor', 'background-color'],
  border: ['borderColor', 'border-color'],
  'border-t': ['borderColor', 'border-top-color'],
  'border-r': ['borderColor', 'border-right-color'],
  'border-b': ['borderColor', 'border-bottom-color'],
  'border-l': ['borderColor', 'border-left-color'],
  outline: ['outlineColor', 'outline-color'],
  fill: ['fill', 'fill'],
};

const RADIUS_SIDES: Record<string, string[]> = {
  rounded: ['border-radius'],
  'rounded-t': ['border-top-left-radius', 'border-top-right-radius'],
  'rounded-r': ['border-top-right-radius', 'border-bottom-right-radius'],
  'rounded-b': ['border-bottom-right-radius', 'border-bottom-left-radius'],
  'rounded-l': ['border-top-left-radius', 'border-bottom-left-radius'],
};

/** Theme namespaces stock Tailwind fills from its own scales, which GitLab's preset replaces outright. */
const THEMED_STOCK =
  /var\(--(color|spacing|radius|shadow|inset-shadow|drop-shadow|text|font-weight|leading|breakpoint|container)\b|--tw-(shadow|inset-shadow|drop-shadow):|^\.(-?z|opacity|duration|ease|animate)-/m;

const toCss = (rules: Rules, indent = '  '): string =>
  Object.entries(rules)
    .map(([key, value]) =>
      typeof value === 'object'
        ? `${indent}${key} {\n${toCss(value as Rules, `${indent}  `)}\n${indent}}`
        : `${indent}${key}: ${value};`,
    )
    .join('\n');

const body = (rule: string) => rule.slice(rule.indexOf('{') + 1, rule.lastIndexOf('}')).trim();

/** Runs the preset's plugin against stand-ins for Tailwind 3's API, keeping its rules as data. */
const pluginRules = (preset: { plugins: { handler: (api: object) => void }[] }) => {
  const rules: Rules = {};
  const add = (defs: Rules) => Object.assign(rules, defs);
  preset.plugins[0].handler({ addComponents: add, addUtilities: add });
  return rules;
};

export const generate = async (): Promise<string> => {
  const preset = require('@gitlab/ui/tailwind.defaults.js');
  const theme = preset.theme;
  const scale = (name: string): Scale => flatten({ ...theme[name], ...theme.extend?.[name] });

  const themeVars: string[] = [];
  const utilities: string[] = [];
  const namespace = (name: string, values: Scale) => {
    for (const [key, value] of Object.entries(values))
      if (/^[\w-]+$/.test(key)) themeVars.push(`  --gl-u-${name}-${key}: ${value};`);
  };
  const functional = (name: string, declarations: string[]) =>
    utilities.push(`@utility gl-${name}-* {\n${declarations.map((d) => `  ${d};`).join('\n')}\n}`);
  const fixed = (name: string, declarations: string[]) =>
    utilities.push(`@utility gl-${name} {\n${declarations.map((d) => `  ${d};`).join('\n')}\n}`);

  namespace('spacing', scale('spacing'));
  namespace('max-w', flatten(theme.extend.maxWidth));
  namespace('w', flatten(theme.extend.width));
  for (const [name, properties] of Object.entries(SPACING_PROPERTIES)) {
    const extra = name === 'max-w' || name === 'w' ? `--gl-u-${name}-*, ` : '';
    functional(name, [
      ...properties.map((p) => `${p}: --value(${extra}--gl-u-spacing-*, [length], [percentage])`),
      ...(extra ? properties.map((p) => `${p}: calc(--value(ratio) * 100%)`) : []),
    ]);
    if (NEGATABLE.test(name)) {
      utilities.push(
        `@utility -gl-${name}-* {\n${properties.map((p) => `  ${p}: calc(--value(--gl-u-spacing-*) * -1);`).join('\n')}\n}`,
      );
    }
  }
  for (const axis of ['x', 'y']) {
    functional(`translate-${axis}`, [
      `--tw-translate-${axis}: --value(--gl-u-spacing-*, [length], [percentage])`,
      'translate: var(--tw-translate-x) var(--tw-translate-y)',
    ]);
    utilities.push(
      `@utility -gl-translate-${axis}-* {\n  --tw-translate-${axis}: calc(--value(--gl-u-spacing-*) * -1);\n  translate: var(--tw-translate-x) var(--tw-translate-y);\n}`,
    );
  }

  for (const [name, [source, property]] of Object.entries(COLOR_PROPERTIES)) {
    namespace(source, scale(source));
    functional(name, [`${property}: --value(--gl-u-${source}-*)`]);
  }
  namespace('textColor', scale('textColor'));
  namespace('fontSize', scale('fontSize'));
  functional('text', [
    'color: --value(--gl-u-textColor-*, [color])',
    'font-size: --value(--gl-u-fontSize-*, [length])',
  ]);

  const radius = scale('borderRadius');
  namespace('radius', radius);
  for (const [name, properties] of Object.entries(RADIUS_SIDES)) {
    functional(
      name,
      properties.map((p) => `${p}: --value(--gl-u-radius-*)`),
    );
  }

  const shadows = scale('boxShadow');
  namespace('shadow', shadows);
  functional('shadow', ['box-shadow: --value(--gl-u-shadow-*)']);
  fixed('shadow', [`box-shadow: ${shadows[''] ?? theme.boxShadow.DEFAULT}`]);

  namespace('fontWeight', scale('fontWeight'));
  namespace('fontFamily', scale('fontFamily'));
  functional('font', [
    'font-weight: --value(--gl-u-fontWeight-*, [number])',
    'font-family: --value(--gl-u-fontFamily-*)',
  ]);
  namespace('lineHeight', scale('lineHeight'));
  functional('leading', ['line-height: --value(--gl-u-lineHeight-*)']);
  namespace('zIndex', scale('zIndex'));
  functional('z', ['z-index: --value(--gl-u-zIndex-*)']);
  namespace('opacity', scale('opacity'));
  functional('opacity', ['opacity: --value(--gl-u-opacity-*)']);
  const durations = scale('transitionDuration');
  namespace('duration', durations);
  functional('duration', [
    '--tw-duration: --value(--gl-u-duration-*, [*])',
    'transition-duration: --value(--gl-u-duration-*, [*])',
  ]);

  const fromPreset = pluginRules(preset);
  const keyframes: string[] = [];
  const presetUtilities = new Map<string, Rules>();
  for (const [selector, rules] of Object.entries(fromPreset)) {
    const name = selector.match(/^\.([\w-]+)$/)?.[1];
    if (!name || typeof rules !== 'object') continue;
    const own: Rules = {};
    for (const [key, value] of Object.entries(rules)) {
      if (key.startsWith('@keyframes')) keyframes.push(`${key} {\n${toCss(value as Rules)}\n}`);
      else own[key] = value;
    }
    presetUtilities.set(name, own);
  }

  const generated = `@theme inline {\n${themeVars.join('\n')}\n}\n\n${utilities.join('\n\n')}\n`;

  // Every stock utility without a GitLab-themed value keeps its stock declarations under a `gl-` name.
  const twIndex = await readFile(require.resolve('tailwindcss/index.css'), 'utf8');
  const loadStylesheet = async (id: string) => ({
    base: process.cwd(),
    content: id === 'tailwindcss' ? twIndex : '',
    path: id,
  });
  const stock = await __unstable__loadDesignSystem('@import "tailwindcss";', { base: process.cwd(), loadStylesheet });
  const ours = await __unstable__loadDesignSystem(`@import "tailwindcss";\n${generated}`, {
    base: process.cwd(),
    loadStylesheet,
  });
  const names = stock.getClassList().map(([name]) => name);
  const stockCss = stock.candidatesToCss(names);
  const claimed = ours.candidatesToCss(names.map((n) => (n.startsWith('-') ? `-gl-${n.slice(1)}` : `gl-${n}`)));
  const properties = new Set<string>();
  const aliases: string[] = [];
  names.forEach((name, i) => {
    const css = stockCss[i];
    if (!css || claimed[i] || THEMED_STOCK.test(css) || !/^-?[\w-]+$/.test(name)) return;
    const [rule, ...rest] = css.split(/\n(?=@property)/);
    if (!rule.startsWith(`.${name.replace(/[^\w-]/g, (c) => `\\${c}`)} {`)) return;
    for (const property of rest) if (property.includes('initial-value')) properties.add(property.trim());
    const glName = name.startsWith('-') ? `-gl-${name.slice(1)}` : `gl-${name}`;
    const extra = presetUtilities.get(name);
    presetUtilities.delete(name);
    aliases.push(`@utility ${glName} {\n  ${body(rule)}${extra ? `\n${toCss(extra)}` : ''}\n}`);
  });
  for (const [name, rules] of presetUtilities) aliases.push(`@utility gl-${name} {\n${toCss(rules)}\n}`);

  return [generated, ...aliases, ...keyframes, ...properties].join('\n\n');
};

export const glUtilities = (): AstroIntegration => ({
  name: 'gl-utilities',
  hooks: {
    'astro:config:setup': async () => {
      await mkdir(dirname(GENERATED), { recursive: true });
      await writeFile(GENERATED, await generate());
    },
  },
});

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import type { AstroIntegration } from 'astro';
import { __unstable__loadDesignSystem } from 'tailwindcss';

type Scale = Record<string, string>;
type Nested = { [key: string]: string | Nested };
type Rules = { [key: string]: string | Rules };

interface Preset {
  theme: Record<string, Nested> & { extend: Record<string, Nested> };
  plugins: { handler: (api: Record<string, (rules: Rules) => void>) => void }[];
}

const require = createRequire(import.meta.url);

export const GL_UTILITIES = 'tmp/gl-utilities.css';

export const installedGitLabUi = (): string => dirname(require.resolve('@gitlab/ui/package.json'));

const flatten = (scale: Nested = {}, prefix = ''): Scale =>
  Object.fromEntries(
    Object.entries(scale).flatMap(([key, value]) => {
      const name = key === 'DEFAULT' ? prefix.replace(/-$/, '') : `${prefix}${key}`;
      return typeof value === 'string' ? [[name, value]] : Object.entries(flatten(value, `${name}-`));
    }),
  );

const SPACING = '--value(--gl-u-spacing-*, [length], [percentage])';
const RATIO = 'calc(--value(ratio) * 100%)';
const NEGATIVE = 'calc(--value(--gl-u-spacing-*) * -1)';

const sided = (properties: string[], value: string) => properties.map((property) => `${property}: ${value}`);

const SPACED: Record<string, string[]> = {
  m: ['margin'],
  mx: ['margin-inline'],
  my: ['margin-block'],
  mt: ['margin-top'],
  mr: ['margin-right'],
  mb: ['margin-bottom'],
  ml: ['margin-left'],
  inset: ['inset'],
  'inset-x': ['inset-inline'],
  'inset-y': ['inset-block'],
  top: ['top'],
  right: ['right'],
  bottom: ['bottom'],
  left: ['left'],
};

const RADII: Record<string, string[]> = {
  rounded: ['border-radius'],
  'rounded-t': ['border-top-left-radius', 'border-top-right-radius'],
  'rounded-r': ['border-top-right-radius', 'border-bottom-right-radius'],
  'rounded-b': ['border-bottom-right-radius', 'border-bottom-left-radius'],
  'rounded-l': ['border-top-left-radius', 'border-bottom-left-radius'],
};

const translate = (axis: string, value: string) => [
  `--tw-translate-${axis}: ${value}`,
  'translate: var(--tw-translate-x) var(--tw-translate-y)',
];

const FUNCTIONAL: Record<string, string[]> = {
  ...Object.fromEntries(Object.entries(SPACED).map(([name, properties]) => [name, sided(properties, SPACING)])),
  p: [`padding: ${SPACING}`],
  px: [`padding-inline: ${SPACING}`],
  py: [`padding-block: ${SPACING}`],
  pt: [`padding-top: ${SPACING}`],
  pr: [`padding-right: ${SPACING}`],
  pb: [`padding-bottom: ${SPACING}`],
  pl: [`padding-left: ${SPACING}`],
  gap: [`gap: ${SPACING}`],
  'gap-x': [`column-gap: ${SPACING}`],
  'gap-y': [`row-gap: ${SPACING}`],
  w: [`width: ${SPACING}`, `width: ${RATIO}`],
  h: [`height: ${SPACING}`],
  'min-w': [`min-width: ${SPACING}`],
  'min-h': [`min-height: ${SPACING}`],
  'max-w': ['max-width: --value(--gl-u-max-w-*, --gl-u-spacing-*, [length], [percentage])', `max-width: ${RATIO}`],
  'max-h': [`max-height: ${SPACING}`],
  basis: [`flex-basis: ${SPACING}`],
  'translate-x': translate('x', SPACING),
  'translate-y': translate('y', SPACING),
  bg: ['background-color: --value(--gl-u-bg-*)'],
  border: ['border-color: --value(--gl-u-border-*)'],
  'border-t': ['border-top-color: --value(--gl-u-border-*)'],
  'border-r': ['border-right-color: --value(--gl-u-border-*)'],
  'border-b': ['border-bottom-color: --value(--gl-u-border-*)'],
  'border-l': ['border-left-color: --value(--gl-u-border-*)'],
  outline: ['outline-color: --value(--gl-u-outline-*)'],
  fill: ['fill: --value(--gl-u-fill-*)'],
  text: ['color: --value(--gl-u-text-color-*, [color])', 'font-size: --value(--gl-u-font-size-*, [length])'],
  ...Object.fromEntries(
    Object.entries(RADII).map(([name, properties]) => [name, sided(properties, '--value(--gl-u-radius-*)')]),
  ),
  shadow: ['box-shadow: --value(--gl-u-shadow-*)'],
  font: ['font-weight: --value(--gl-u-font-weight-*, [number])', 'font-family: --value(--gl-u-font-family-*)'],
  leading: ['line-height: --value(--gl-u-leading-*)'],
  z: ['z-index: --value(--gl-u-z-*)'],
  opacity: ['opacity: --value(--gl-u-opacity-*)'],
  duration: ['--tw-duration: --value(--gl-u-duration-*, [*])', 'transition-duration: --value(--gl-u-duration-*, [*])'],
};

const NEGATED: Record<string, string[]> = {
  ...Object.fromEntries(Object.entries(SPACED).map(([name, properties]) => [name, sided(properties, NEGATIVE)])),
  'translate-x': translate('x', NEGATIVE),
  'translate-y': translate('y', NEGATIVE),
};

const namespaces = ({ theme }: Preset): Record<string, Scale> => {
  const scale = (name: string) => flatten({ ...theme[name], ...theme.extend[name] });

  return {
    spacing: scale('spacing'),
    'max-w': scale('maxWidth'),
    bg: scale('backgroundColor'),
    border: scale('borderColor'),
    outline: scale('outlineColor'),
    fill: scale('fill'),
    'text-color': scale('textColor'),
    'font-size': scale('fontSize'),
    radius: scale('borderRadius'),
    shadow: scale('boxShadow'),
    'font-weight': scale('fontWeight'),
    'font-family': scale('fontFamily'),
    leading: scale('lineHeight'),
    z: scale('zIndex'),
    opacity: scale('opacity'),
    duration: scale('transitionDuration'),
  };
};

/** Stock utilities whose values come from a theme namespace GitLab's preset fills differently. */
const THEMED_STOCK =
  /var\(--(color|spacing|radius|shadow|inset-shadow|drop-shadow|text|font-weight|leading|breakpoint|container)\b|--tw-(shadow|inset-shadow|drop-shadow):|^\.(-?z|opacity|duration|ease|animate)-/m;

const utility = (name: string, declarations: string[]) =>
  `@utility ${name} {\n${declarations.map((declaration) => `  ${declaration};`).join('\n')}\n}`;

const toCss = (rules: Rules, indent = '  '): string =>
  Object.entries(rules)
    .map(([key, value]) =>
      typeof value === 'string'
        ? `${indent}${key}: ${value};`
        : `${indent}${key} {\n${toCss(value, `${indent}  `)}\n${indent}}`,
    )
    .join('\n');

/** The preset's plugin is written against Tailwind 3's API, which Tailwind 4 has no equivalent of. */
const pluginRules = ({ plugins }: Preset) => {
  const rules: Rules = {};
  const add = (more: Rules) => Object.assign(rules, more);
  plugins[0].handler({ addComponents: add, addUtilities: add });

  const keyframes: string[] = [];
  const byName = new Map<string, Rules>();
  for (const [selector, body] of Object.entries(rules)) {
    const name = /^\.([\w-]+)$/.exec(selector)?.[1];
    if (!name || typeof body === 'string') continue;
    const own: Rules = {};
    for (const [key, value] of Object.entries(body)) {
      if (key.startsWith('@keyframes') && typeof value !== 'string') keyframes.push(`${key} {\n${toCss(value)}\n}`);
      else own[key] = value;
    }
    byName.set(name, own);
  }
  return { byName, keyframes };
};

const glName = (name: string) => (name.startsWith('-') ? `-gl-${name.slice(1)}` : `gl-${name}`);

const aliases = async (functional: string, byName: Map<string, Rules>) => {
  const index = await readFile(require.resolve('tailwindcss/index.css'), 'utf8');
  const options = {
    base: process.cwd(),
    loadStylesheet: async (id: string) => ({
      base: process.cwd(),
      content: id === 'tailwindcss' ? index : '',
      path: id,
    }),
  };
  const stock = await __unstable__loadDesignSystem('@import "tailwindcss";', options);
  const ours = await __unstable__loadDesignSystem(`@import "tailwindcss";\n${functional}`, options);

  const names = stock.getClassList().map(([name]) => name);
  const stockCss = stock.candidatesToCss(names);
  const claimed = ours.candidatesToCss(names.map(glName));
  const properties = new Set<string>();
  const rules: string[] = [];

  names.forEach((name, i) => {
    const css = stockCss[i];
    if (!css || claimed[i] || THEMED_STOCK.test(css) || !/^-?[\w-]+$/.test(name)) return;
    const [rule, ...rest] = css.split(/\n(?=@property)/);
    if (!rule.startsWith(`.${name} {`)) return;
    for (const property of rest) if (property.includes('initial-value')) properties.add(property.trim());
    const extra = byName.get(name);
    byName.delete(name);
    const body = rule.slice(rule.indexOf('{') + 1, rule.lastIndexOf('}')).trim();
    rules.push(`@utility ${glName(name)} {\n  ${body}${extra ? `\n${toCss(extra)}` : ''}\n}`);
  });
  for (const [name, extra] of byName) rules.push(`@utility gl-${name} {\n${toCss(extra)}\n}`);

  return [...rules, ...properties];
};

export const generate = async (directory: string): Promise<string> => {
  const preset: Preset = require(resolve(directory, 'tailwind.defaults.js'));

  const theme = Object.entries(namespaces(preset)).flatMap(([namespace, scale]) =>
    Object.entries(scale)
      .filter(([key]) => /^[\w-]+$/.test(key))
      .map(([key, value]) => `  --gl-u-${namespace}-${key}: ${value};`),
  );
  const shadow = flatten(preset.theme.boxShadow)[''];
  const functional = [
    `@theme inline {\n${theme.join('\n')}\n}`,
    ...Object.entries(FUNCTIONAL).map(([name, declarations]) => utility(`gl-${name}-*`, declarations)),
    ...Object.entries(NEGATED).map(([name, declarations]) => utility(`-gl-${name}-*`, declarations)),
    utility(glName('shadow'), [`box-shadow: ${shadow}`]),
  ].join('\n\n');

  const { byName, keyframes } = pluginRules(preset);

  return [functional, ...(await aliases(functional, byName)), ...keyframes].join('\n\n');
};

export const glUtilities = (): AstroIntegration => ({
  name: 'gl-utilities',
  hooks: {
    'astro:config:setup': async ({ command }) => {
      // `astro preview` serves a finished build, and the screenshot container runs it as root.
      if (command === 'preview') return;
      await mkdir(dirname(GL_UTILITIES), { recursive: true });
      await writeFile(GL_UTILITIES, await generate(installedGitLabUi()));
    },
  },
});

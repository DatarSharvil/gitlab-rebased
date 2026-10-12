import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import { __unstable__loadDesignSystem } from 'tailwindcss';

type Scale = Record<string, string>;
type Nested = { [key: string]: string | string[] | Nested };
type Rules = { [key: string]: string | Rules };
type DesignSystem = Awaited<ReturnType<typeof __unstable__loadDesignSystem>>;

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
      if (typeof value === 'string') return [[name, value]];
      if (Array.isArray(value)) return [[name, value.join(', ')]];
      return Object.entries(flatten(value, `${name}-`));
    }),
  );

const SPACING = '--value(--gl-u-spacing-*, [length], [percentage])';
const RATIO = 'calc(--value(ratio) * 100%)';
const NEGATIVE = 'calc(--value(--gl-u-spacing-*) * -1)';
const NEGATIVE_RATIO = 'calc(--value(ratio) * -100%)';
const COLOR = '--value(--gl-u-colors-*)';
const FILTER =
  'var(--tw-blur,) var(--tw-brightness,) var(--tw-contrast,) var(--tw-grayscale,) var(--tw-hue-rotate,) var(--tw-invert,) var(--tw-saturate,) var(--tw-sepia,) var(--tw-drop-shadow,)';

const sided = (properties: string[], ...values: string[]) =>
  values.flatMap((value) => properties.map((property) => `${property}: ${value}`));

const INSET: Record<string, string[]> = {
  inset: ['inset'],
  'inset-x': ['inset-inline'],
  'inset-y': ['inset-block'],
  top: ['top'],
  right: ['right'],
  bottom: ['bottom'],
  left: ['left'],
};

const MARGIN: Record<string, string[]> = {
  m: ['margin'],
  mx: ['margin-inline'],
  my: ['margin-block'],
  mt: ['margin-top'],
  mr: ['margin-right'],
  mb: ['margin-bottom'],
  ml: ['margin-left'],
};

const RADII: Record<string, string[]> = {
  rounded: ['border-radius'],
  'rounded-t': ['border-top-left-radius', 'border-top-right-radius'],
  'rounded-r': ['border-top-right-radius', 'border-bottom-right-radius'],
  'rounded-b': ['border-bottom-right-radius', 'border-bottom-left-radius'],
  'rounded-l': ['border-top-left-radius', 'border-bottom-left-radius'],
  'rounded-tl': ['border-top-left-radius'],
  'rounded-tr': ['border-top-right-radius'],
  'rounded-br': ['border-bottom-right-radius'],
  'rounded-bl': ['border-bottom-left-radius'],
  'rounded-s': ['border-start-start-radius', 'border-end-start-radius'],
  'rounded-e': ['border-start-end-radius', 'border-end-end-radius'],
  'rounded-ss': ['border-start-start-radius'],
  'rounded-se': ['border-start-end-radius'],
  'rounded-es': ['border-end-start-radius'],
  'rounded-ee': ['border-end-end-radius'],
};

/** Tailwind 3 families that read `theme.colors`, which the preset sets; the declarations are Tailwind 4's own. */
const COLORED = ['stroke', 'divide', 'from', 'via', 'to', 'caret', 'accent', 'placeholder', 'decoration'];
const STOCK_COLOR = '#010203';
const STOCK_LENGTH = '3.21px';

const translate = (axis: string, ...values: string[]) => [
  ...values.map((value) => `--tw-translate-${axis}: ${value}`),
  'translate: var(--tw-translate-x) var(--tw-translate-y)',
];

const families = (defaults: Scale, stock: DesignSystem): Record<string, string[]> => ({
  ...Object.fromEntries(Object.entries(MARGIN).map(([name, properties]) => [name, sided(properties, SPACING)])),
  ...Object.fromEntries(Object.entries(INSET).map(([name, properties]) => [name, sided(properties, SPACING, RATIO)])),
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
  'space-x': stockDeclarations(stock, `space-x-[${STOCK_LENGTH}]`, STOCK_LENGTH, '--value(--gl-u-spacing-*)'),
  'space-y': stockDeclarations(stock, `space-y-[${STOCK_LENGTH}]`, STOCK_LENGTH, '--value(--gl-u-spacing-*)'),
  w: sided(['width'], SPACING, RATIO),
  h: sided(['height'], SPACING, RATIO),
  'min-w': [`min-width: ${SPACING}`],
  'min-h': [`min-height: ${SPACING}`],
  'max-w': sided(['max-width'], '--value(--gl-u-max-w-*, --gl-u-spacing-*, [length], [percentage])', RATIO),
  'max-h': [`max-height: ${SPACING}`],
  basis: sided(['flex-basis'], SPACING, RATIO),
  'translate-x': translate('x', SPACING, RATIO),
  'translate-y': translate('y', SPACING, RATIO),
  bg: ['background-color: --value(--gl-u-bg-*)'],
  border: ['border-color: --value(--gl-u-border-*)'],
  'border-t': ['border-top-color: --value(--gl-u-border-*)'],
  'border-r': ['border-right-color: --value(--gl-u-border-*)'],
  'border-b': ['border-bottom-color: --value(--gl-u-border-*)'],
  'border-l': ['border-left-color: --value(--gl-u-border-*)'],
  outline: ['outline-color: --value(--gl-u-outline-*)'],
  fill: ['fill: --value(--gl-u-fill-*)'],
  ...Object.fromEntries(
    COLORED.map((name) => [name, stockDeclarations(stock, `${name}-[${STOCK_COLOR}]`, STOCK_COLOR, COLOR)]),
  ),
  text: ['color: --value(--gl-u-text-color-*, [color])', 'font-size: --value(--gl-u-font-size-*, [length])'],
  ...Object.fromEntries(
    Object.entries(RADII).map(([name, properties]) => [name, sided(properties, '--value(--gl-u-radius-*)')]),
  ),
  shadow: ['box-shadow: --value(--gl-u-shadow-*)'],
  'drop-shadow': ['--tw-drop-shadow: --value(--gl-u-drop-shadow-*)', `filter: ${FILTER}`],
  font: ['font-weight: --value(--gl-u-font-weight-*, [number])', 'font-family: --value(--gl-u-font-family-*)'],
  leading: ['line-height: --value(--gl-u-leading-*)'],
  z: ['z-index: --value(--gl-u-z-*)'],
  opacity: ['opacity: --value(--gl-u-opacity-*)'],
  duration: ['--tw-duration: --value(--gl-u-duration-*, [*])', 'transition-duration: --value(--gl-u-duration-*, [*])'],
  ease: ['--tw-ease: --value(--gl-u-ease-*)', 'transition-timing-function: --value(--gl-u-ease-*)'],
  transition: [
    'transition-property: --value(--gl-u-transition-*)',
    `transition-timing-function: var(--tw-ease, ${defaults.ease})`,
    `transition-duration: var(--tw-duration, ${defaults.duration})`,
  ],
  animate: ['animation: --value(--gl-u-animate-*)'],
  'grid-rows': ['grid-template-rows: --value(--gl-u-grid-rows-*)'],
});

const NEGATED: Record<string, string[]> = {
  ...Object.fromEntries(Object.entries(MARGIN).map(([name, properties]) => [name, sided(properties, NEGATIVE)])),
  ...Object.fromEntries(
    Object.entries(INSET).map(([name, properties]) => [name, sided(properties, NEGATIVE, NEGATIVE_RATIO)]),
  ),
  'translate-x': translate('x', NEGATIVE, NEGATIVE_RATIO),
  'translate-y': translate('y', NEGATIVE, NEGATIVE_RATIO),
};

const namespaces = ({ theme }: Preset): Record<string, Scale> => {
  const scale = (name: string) => flatten({ ...theme[name], ...theme.extend[name] });
  const dropShadows = Object.fromEntries(
    Object.entries(theme.dropShadow).map(([key, value]) => [
      key,
      [value]
        .flat()
        .map((shadow) => `drop-shadow(${shadow})`)
        .join(' '),
    ]),
  );

  return {
    spacing: scale('spacing'),
    'max-w': scale('maxWidth'),
    bg: scale('backgroundColor'),
    border: scale('borderColor'),
    outline: scale('outlineColor'),
    fill: scale('fill'),
    colors: scale('colors'),
    'text-color': scale('textColor'),
    'font-size': scale('fontSize'),
    radius: scale('borderRadius'),
    shadow: scale('boxShadow'),
    'drop-shadow': flatten(dropShadows),
    'font-weight': scale('fontWeight'),
    'font-family': scale('fontFamily'),
    leading: scale('lineHeight'),
    z: scale('zIndex'),
    opacity: scale('opacity'),
    duration: scale('transitionDuration'),
    ease: scale('transitionTimingFunction'),
    transition: scale('transitionProperty'),
    animate: scale('animation'),
    'grid-rows': scale('gridTemplateRows'),
  };
};

/** Tailwind 3's values for the theme variables Tailwind 4 utilities read, where the preset relies on them. */
const tailwind3Theme = (defaults: Scale): Scale => ({
  '--default-transition-duration': defaults.duration,
  '--default-transition-timing-function': defaults.ease,
  '--blur-sm': '4px',
  '--blur-md': '12px',
  '--blur-lg': '16px',
  '--blur-xl': '24px',
  '--blur-2xl': '40px',
  '--blur-3xl': '64px',
  '--tracking-tighter': '-0.05em',
  '--tracking-tight': '-0.025em',
  '--tracking-normal': '0em',
  '--tracking-wide': '0.025em',
  '--tracking-wider': '0.05em',
  '--tracking-widest': '0.1em',
  '--aspect-video': '16 / 9',
});

/** Tailwind 3's rules for the utilities Tailwind 4 kept the name of and changed. */
const TAILWIND_3_RULES: Record<string, string> = {
  'outline-none': '  outline: 2px solid transparent;\n  outline-offset: 2px;',
  outline: '  outline-style: solid;',
};

/** Tailwind 3 names Tailwind 4 still compiles and leaves out of its class list, and the preset's own extensions. */
const UNLISTED = [
  'blur',
  'backdrop-blur',
  'flex-grow',
  'flex-grow-0',
  'flex-shrink',
  'flex-shrink-0',
  'overflow-ellipsis',
  'decoration-slice',
  'decoration-clone',
  'grow-2',
  ...['', '-x', '-y', '-t', '-r', '-b', '-l'].map((side) => `border${side}-1`),
];

/** Families the preset themes or switches off, whose stock values would otherwise pass for GitLab's. */
const THEMED_STOCK = /^-?(z|opacity|duration|ease|animate|shadow|inset-shadow|drop-shadow|ring|inset-ring)(-|$)/;

const STOCK_THEME_VARIABLE = /var\(--(?!tw-|gl-)/;

const escapeClass = (name: string) => name.replace(/[^\w-]/g, (character) => `\\${character}`);

const stockRule = (stock: DesignSystem, name: string) => {
  const css = stock.candidatesToCss([name])[0];
  if (!css) return undefined;
  const [rule, ...properties] = css.split(/\n(?=@property)/);
  const open = rule.indexOf(' {\n');
  const selector = rule.slice(0, open).replace(`.${escapeClass(name)}`, '&');
  if (!selector.includes('&')) return undefined;
  const inner = rule.slice(open + 3, rule.lastIndexOf('}')).trimEnd();
  return {
    body: selector === '&' ? inner : `  ${selector} {\n${inner.replace(/^/gm, '  ')}\n  }`,
    properties: properties.filter((property) => property.includes('initial-value')).map((property) => property.trim()),
  };
};

const stockDeclarations = (stock: DesignSystem, candidate: string, stand: string, value: string): string[] => {
  const rule = stockRule(stock, candidate);
  if (!rule) throw new Error(`Tailwind no longer compiles ${candidate}`);
  const body = rule.body.replaceAll(stand, value);
  return body.includes('{') ? [body] : body.split('\n').map((line) => line.trim().replace(/;$/, ''));
};

const utility = (name: string, declarations: string[]) =>
  `@utility ${name} {\n${declarations.map((declaration) => (declaration.includes('{') ? declaration : `  ${declaration};`)).join('\n')}\n}`;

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

/** Tailwind 3 gives a family a bare utility for its scale's DEFAULT. */
const bare = (functional: Record<string, string[]>, scales: Record<string, Scale>) =>
  Object.entries(functional).flatMap(([name, declarations]) =>
    Object.entries(scales)
      .filter(([namespace, scale]) => scale[''] && declarations.some((d) => d.includes(`--gl-u-${namespace}-*`)))
      .map(([namespace, scale]) =>
        utility(
          glName(name),
          declarations
            .filter((d) => !d.includes('--value(') || d.includes(`--gl-u-${namespace}-*`))
            .map((d) => d.replace(/--value\([^)]*\)/g, scale[''])),
        ),
      ),
  );

const loadStock = async (css: string) => {
  const index = await readFile(require.resolve('tailwindcss/index.css'), 'utf8');
  return __unstable__loadDesignSystem(`@import "tailwindcss";\n${css}`, {
    base: process.cwd(),
    loadStylesheet: async (id: string) => ({
      base: process.cwd(),
      content: id === 'tailwindcss' ? index : '',
      path: id,
    }),
  });
};

const aliases = (stock: DesignSystem, ours: DesignSystem, theme: Scale, byName: Map<string, Rules>) => {
  const names = [...stock.getClassList().map(([name]) => name), ...UNLISTED].filter(
    (name) => /^-?[\w-]+$/.test(name) && !THEMED_STOCK.test(name),
  );
  const claimed = ours.candidatesToCss(names.map(glName));
  const properties = new Set<string>();
  const rules: string[] = [];

  names.forEach((name, i) => {
    const rule = stockRule(stock, name);
    if (!rule || claimed[i]) return;
    const body =
      TAILWIND_3_RULES[name] ??
      rule.body.replace(/var\((--[\w-]+)\)/g, (variable, property) => theme[property] ?? variable);
    if (STOCK_THEME_VARIABLE.test(body)) return;
    for (const property of rule.properties) properties.add(property);
    const extra = byName.get(name);
    byName.delete(name);
    rules.push(`@utility ${glName(name)} {\n${body}${extra ? `\n${toCss(extra)}` : ''}\n}`);
  });
  for (const [name, extra] of byName) rules.push(`@utility gl-${name} {\n${toCss(extra)}\n}`);

  return [...rules, ...properties];
};

export const generate = async (directory: string): Promise<string> => {
  const preset: Preset = require(resolve(directory, 'tailwind.defaults.js'));
  const scales = namespaces(preset);
  const defaults = { duration: scales.duration[''], ease: scales.ease[''] };
  const stock = await loadStock('');

  const theme = Object.entries(scales).flatMap(([namespace, scale]) =>
    Object.entries(scale)
      .filter(([key]) => /^[\w-]+$/.test(key))
      .map(([key, value]) => `  --gl-u-${namespace}-${key}: ${value};`),
  );
  const functional = families(defaults, stock);
  const generated = [
    // Tailwind 3's default theme has the keyframes the preset's `spin` animation names.
    `@theme inline {\n${theme.join('\n')}\n  @keyframes spin {\n    to {\n      transform: rotate(360deg);\n    }\n  }\n}`,
    ...Object.entries(functional).map(([name, declarations]) => utility(`${glName(name)}-*`, declarations)),
    ...Object.entries(NEGATED).map(([name, declarations]) => utility(`${glName(`-${name}`)}-*`, declarations)),
    ...bare(functional, scales),
  ].join('\n\n');

  const { byName, keyframes } = pluginRules(preset);
  const ours = await loadStock(generated);

  return [generated, ...aliases(stock, ours, tailwind3Theme(defaults), byName), ...keyframes].join('\n\n');
};

const versionOf = async (manifest: string) => JSON.parse(await readFile(manifest, 'utf8')).version;

const stamp = async (directory: string) => {
  const generator = createHash('sha256')
    .update(await readFile(fileURLToPath(import.meta.url)))
    .digest('hex');
  const ui = await versionOf(resolve(directory, 'package.json'));
  const tailwind = await versionOf(require.resolve('tailwindcss/package.json'));
  return `/* @gitlab/ui ${ui}, tailwindcss ${tailwind}, generator ${generator.slice(0, 12)} */`;
};

export const glUtilities = (): AstroIntegration => ({
  name: 'gl-utilities',
  hooks: {
    'astro:config:setup': async ({ command }) => {
      // `astro preview` serves a finished build, and the screenshot container runs it as root.
      if (command === 'preview') return;
      const directory = installedGitLabUi();
      const header = await stamp(directory);
      const existing = await readFile(GL_UTILITIES, 'utf8').catch(() => '');
      if (existing.startsWith(`${header}\n`)) return;
      await mkdir(dirname(GL_UTILITIES), { recursive: true });
      // Another dev server may be reading the file while this one writes it.
      const partial = `${GL_UTILITIES}.${process.pid}`;
      await writeFile(partial, `${header}\n${await generate(directory)}`);
      await rename(partial, GL_UTILITIES);
    },
  },
});

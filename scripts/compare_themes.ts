import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { generate, installedGitLabUi, loadTailwind } from '../src/web/styles/glUtilities';

const THEME = 'src/web/styles/theme.css';
const GL_THEME = 'src/web/styles/glTheme.css';

// Utility families to try with each key of the generator's scale of the same name.
const FAMILIES: Record<string, string[]> = {
  spacing: ['m', 'p', 'px', 'gap', 'w', 'h', 'min-h', 'top', '-mt', 'space-x'],
  'max-w': ['max-w'],
  bg: ['bg'],
  border: ['border', 'border-t'],
  outline: ['outline'],
  fill: ['fill'],
  colors: ['bg', 'text', 'border', 'fill', 'from', 'divide'],
  'text-color': ['text'],
  'font-size': ['text'],
  radius: ['rounded', 'rounded-t'],
  shadow: ['shadow'],
  'drop-shadow': ['drop-shadow'],
  'font-weight': ['font'],
  'font-family': ['font'],
  leading: ['leading'],
  z: ['z'],
  opacity: ['opacity'],
  duration: ['duration'],
  ease: ['ease'],
  transition: ['transition'],
  animate: ['animate'],
  'grid-rows': ['grid-rows'],
};

const BARE = ['shadow', 'drop-shadow', 'transition', 'duration', 'ease', 'focus', 'bg-control', 'w-1/2', 'top-1/2'];

const escapeClass = (name: string) => name.replace(/[^\w-]/g, (character) => `\\${character}`);

/** A rule with its class written as `.X`, and the spellings Tailwind 4 varies on its own folded together. */
const normalised = (css: string | null, name: string) => {
  if (!css) return null;
  const rule = css.split(/\n(?=@property)/)[0];
  const open = rule.indexOf('{');
  const body = rule
    .slice(open)
    .replaceAll('currentColor', 'currentcolor')
    .replace(/(?<![\d.])0\.(?=\d)/g, '.')
    .replace(/(\b[\w-]+): -?1px;\s+(?=\1: )/g, '');
  return `${rule.slice(0, open).replace(`.${escapeClass(name)}`, '.X')}${body}`.replace(/\s+/g, ' ').trim();
};

const generated = await generate(installedGitLabUi());
const glTheme = await readFile(GL_THEME, 'utf8');
const ours = await loadTailwind(generated);
const plain = await loadTailwind(glTheme);

const scales = Object.keys(FAMILIES).sort((a, b) => b.length - a.length);
const candidates = new Set(BARE);
for (const [, variable] of generated.matchAll(/^ {2}--gl-u-([\w-]+): /gm)) {
  const scale = scales.find((name) => variable.startsWith(`${name}-`));
  if (scale) for (const family of FAMILIES[scale]) candidates.add(`${family}-${variable.slice(scale.length + 1)}`);
}

const same: string[] = [];
const differ: string[] = [];
const missing: string[] = [];
for (const name of candidates) {
  const gl = name.startsWith('-') ? `-gl-${name.slice(1)}` : `gl-${name}`;
  const a = normalised(ours.candidatesToCss([gl])[0], gl);
  const b = normalised(plain.candidatesToCss([name])[0], name);
  if (!a) continue;
  if (!b) missing.push(name);
  else if (a === b) same.push(name);
  else differ.push(`${name}\n    generator: ${a}\n    glTheme:   ${b}`);
}

// Today's markup against today's theme, then with glTheme's values added, then with Tailwind's own scales gone too.
const theme = (await readFile(THEME, 'utf8')).replace(/^@(import|source)[^;]+;\n/gm, '');
const added = glTheme.replace(/^ {2}--[\w-]+(\*)?: initial;\n/gm, '');
const sources = execFileSync('git', ['ls-files', 'src/**/*.vue', 'src/**/*.astro', 'src/**/*.ts'], {
  encoding: 'utf8',
});
const tokens = new Set<string>();
for (const file of sources.trim().split('\n'))
  for (const token of (await readFile(file, 'utf8')).split(/[\s"'`{}()<>,;=]+/))
    if (/^[!\w@:[\]/.-]+$/.test(token)) tokens.add(token);
const list = [...tokens];
const [today, alongside, replaced] = await Promise.all(
  [theme, theme + added, theme + glTheme].map(async (css) => (await loadTailwind(css)).candidatesToCss(list)),
);
const used = list.filter((_, i) => today[i]);
const changed = list.filter((_, i) => today[i] && today[i] !== alongside[i]);
const gone = list.filter((_, i) => today[i] && !replaced[i]);

console.log(`Every themed gl- utility (${same.length + differ.length + missing.length}), against its glTheme twin:`);
console.log(`  same CSS:   ${same.length}`);
console.log(`  different:  ${differ.length}`);
console.log(`  missing:    ${missing.length} ${missing.join(' ')}`);
console.log(`\nClasses today's markup uses (${used.length}):`);
console.log(`  changed by adding glTheme's values alongside Tailwind's: ${changed.length}`);
console.log(`  gone once Tailwind's own scales are reset:               ${gone.length}`);
if (process.argv.includes('--verbose')) {
  console.log(`\nDifferent:\n${differ.join('\n')}`);
  console.log(`\nChanged alongside:\n  ${changed.join(' ')}`);
  console.log(`\nGone:\n  ${gone.join(' ')}`);
}

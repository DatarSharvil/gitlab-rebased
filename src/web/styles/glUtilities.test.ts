import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { __unstable__loadDesignSystem } from 'tailwindcss';
import { beforeAll, describe, expect, it } from 'vitest';
import { generate, installedGitLabUi } from './glUtilities';

const require = createRequire(import.meta.url);

let compile: (candidate: string) => string | null;

beforeAll(async () => {
  const index = await readFile(require.resolve('tailwindcss/index.css'), 'utf8');
  const design = await __unstable__loadDesignSystem(`@import "tailwindcss";\n${await generate(installedGitLabUi())}`, {
    base: process.cwd(),
    loadStylesheet: async (id: string) => ({
      base: process.cwd(),
      content: id === 'tailwindcss' ? index : '',
      path: id,
    }),
  });
  compile = (candidate) => design.candidatesToCss([candidate])[0];
}, 30_000);

describe('a gl- utility', () => {
  it.each([
    ['gl-transition', 'transition-duration: var(--tw-duration, 200ms)'],
    ['gl-transition', 'transition-timing-function: var(--tw-ease, ease)'],
    ['gl-transition-box-shadow', 'transition-property: box-shadow'],
    ['gl-ease-linear', 'transition-timing-function: linear'],
    ['gl-duration', 'transition-duration: 200ms'],
    ['gl-animate-spin', 'animation: spin 0.6s infinite linear'],
    ['gl-blur-sm', '--tw-blur: blur(4px)'],
    ['gl-outline-none', 'outline: 2px solid transparent'],
    ['gl-drop-shadow', '--tw-drop-shadow: drop-shadow(0 0 0.5px'],
    ['gl-grid-rows-auto', 'grid-template-rows: auto'],
    ['gl-top-1/2', 'top: calc(1 / 2 * 100%)'],
    ['-gl-translate-y-1/2', '--tw-translate-y: calc(1 / 2 * -100%)'],
    ['gl-h-1/2', 'height: calc(1 / 2 * 100%)'],
    ['gl-rounded-tl-base', 'border-top-left-radius: .25rem'],
    ['gl-rounded-ee-lg', 'border-end-end-radius: var(--gl-border-radius-lg)'],
    ['gl-from-blue-500', '--tw-gradient-from: var(--blue-500)'],
    ['gl-flex-grow', 'flex-grow: 1'],
  ])('%s has the value GitLab’s Tailwind 3 preset gives it: %s', (candidate, declaration) => {
    expect(compile(candidate)).toContain(declaration);
  });

  it.each(['gl-ring', 'gl-font-sans', 'gl-blur-xs', 'gl-shadow-inner'])(
    '%s does not exist, as GitLab’s preset has no such value',
    (candidate) => {
      expect(compile(candidate)).toBeNull();
    },
  );
});

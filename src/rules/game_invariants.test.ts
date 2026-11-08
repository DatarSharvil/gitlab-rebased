import { describe, expect, it } from 'vitest';
import { sourcesOf } from './tree';

const GAME = 'src/web/index/game/';
const LEVELS = `${GAME}levels/`;

const web = sourcesOf('web');
const CHROME = ['GameHud', 'LevelCaption', 'StoryGame', 'TouchPad'].map((name) => `src/web/index/${name}.vue`);
const game = web.filter(({ name }) => name.startsWith(GAME) || CHROME.includes(name));
const levels = web.filter(({ name }) => name.startsWith(LEVELS) && !name.endsWith('Route.ts'));

const naming = (pattern: RegExp, files = game) =>
  files.filter(({ source }) => pattern.test(source)).map(({ name }) => name);

describe('the game', () => {
  it('keeps brand orange to the runner, the collectible glow and the HUD marker', () => {
    expect(naming(/#fb8017/i), 'Name the orange once, in kitPalette.ts, and the HUD marker’s --acc.').toEqual([
      'src/web/index/StoryGame.vue',
      `${GAME}kitPalette.ts`,
    ]);
    expect(naming(/\bORANGE\b/), 'Only the runner draws in ORANGE.').toEqual([
      `${GAME}kitPalette.ts`,
      `${GAME}runner.ts`,
    ]);
    expect(naming(/var\(--acc\)/), 'Only the HUD’s toast marker uses --acc.').toEqual(['src/web/index/GameHud.vue']);
  });

  it('lays every level out from the reference width, never the viewport', () => {
    expect(levels.length).toBeGreaterThan(0);
    expect(
      naming(/innerWidth|innerHeight|clientWidth|devicePixelRatio|viewOf|view\.W\b/, levels),
      'Size a level from RW in view.ts and the logical height its layout is handed.',
    ).toEqual([]);
    expect(
      levels
        .filter(({ source }) => !/import \{[^}]*\bRW\b[^}]*\} from '\.\.\/view'/.test(source))
        .map(({ name }) => name),
      'Measure the level from RW.',
    ).toEqual([]);
  });

  it('reads the device pixel ratio only where the scale rule is applied', () => {
    expect(naming(/devicePixelRatio/)).toEqual(['src/web/index/StoryGame.vue']);
  });

  it('hands each level only its own slice of the run, never the figures', () => {
    expect(
      naming(/from '[^']*(?:storyFigures|figureFixtures|storyYear|projections)[^']*'/, levels),
      'A level is built from its StoryLevel; add what it needs to storyLevels.',
    ).toEqual([]);
  });

  it('opens every level module with the design drop it was ported from', () => {
    expect(
      levels.filter(({ source }) => !/^\/\/ Ported from kit \d{4}-\d{2}-\d{2}/.test(source)).map(({ name }) => name),
    ).toEqual([]);
  });
});

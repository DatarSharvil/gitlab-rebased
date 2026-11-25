import { describe, expect, it } from 'vitest';
import { sourcesOf } from './tree';

const GAME = 'src/web/index/game/';
const LEVELS = `${GAME}levels/`;

const web = sourcesOf('web');
const CHROME = [
  'EndScreen',
  'GameHud',
  'GateCanvas',
  'LevelCaption',
  'LevelCard',
  'StoryGame',
  'StoryRun',
  'TouchPad',
].map((name) => `src/web/index/${name}.vue`);
const game = web.filter(({ name }) => name.startsWith(GAME) || CHROME.includes(name));
const levels = web.filter(({ name }) => name.startsWith(LEVELS) && !name.endsWith('Route.ts'));

const naming = (pattern: RegExp, files = game) =>
  files.filter(({ source }) => pattern.test(source)).map(({ name }) => name);

describe('the game', () => {
  it('names brand orange once, in kitPalette.ts, and hands it out only where the kit draws it', () => {
    expect(
      naming(/#fb8017/i),
      'Name the orange once in kitPalette.ts, and the HUD marker’s --acc once in gameTokens.css.',
    ).toEqual([`${GAME}gameTokens.css`, `${GAME}kitPalette.ts`]);
    expect(naming(/\bORANGE\b/), 'The runner draws in ORANGE; the world reads the kit’s B.o500 or its fires.').toEqual([
      `${GAME}kitPalette.ts`,
      `${GAME}runner.ts`,
    ]);
    expect(
      naming(/\bB\.o500\b|\bBR\.orange\b|\bFIRE(?:_O)?\b/),
      'Use the orange only where kit/game.js does: Camp, The big climb’s peak, Your class’s gate and the fires.',
    ).toEqual([
      `${GAME}kitPalette.ts`,
      `${LEVELS}bigClimb.ts`,
      `${LEVELS}camp.ts`,
      `${LEVELS}yourClass.ts`,
      `${GAME}materials.ts`,
    ]);
    expect(
      naming(/var\(--acc\)/, [...game, ...sourcesOf('service')]),
      'Use --acc only where kit/game.css does (the HUD, the loader’s log), in the flash on a caption figure that changed, and on your leaderboard row: orange marks you as it marks the runner.',
    ).toEqual([
      'src/web/index/GameHud.vue',
      'src/web/index/LevelCaption.vue',
      'src/service/bugRun/LeaderboardPage.vue',
      'src/service/surface/StorySurface.vue',
    ]);
  });

  it('holds brand orange in exactly the constants the kit holds it in, whatever they are called', () => {
    const modules = import.meta.glob<Record<string, unknown>>(
      ['../web/index/game/**/*.ts', '!../web/index/game/**/*.test.ts'],
      { eager: true },
    );
    const found: string[] = [];
    const walk = (value: unknown, path: string, seen: Set<unknown>) => {
      if (typeof value === 'string' && value.toLowerCase() === '#fb8017') found.push(path);
      if (typeof value !== 'object' || value === null || seen.has(value)) return;
      seen.add(value);
      for (const [key, inner] of Object.entries(value)) walk(inner, `${path}.${key}`, seen);
    };
    for (const [file, exports] of Object.entries(modules))
      for (const [name, value] of Object.entries(exports))
        walk(value, `${file.replace('../web/index/game/', '')} ${name}`, new Set());

    expect(
      found.filter((path) => !path.startsWith('runner.ts ')).sort(),
      'kit/game.js holds #fb8017 in BR.orange, B.o500, FAM 7, 10 and 14, FIRE and FIRE_O, and the runner’s own.',
    ).toEqual([
      'kitPalette.ts B.o500',
      'kitPalette.ts BR.orange',
      'kitPalette.ts FAM.10.sky.3',
      'kitPalette.ts FAM.14.acc',
      'kitPalette.ts FAM.14.sky.2',
      'kitPalette.ts FAM.7.acc',
      'kitPalette.ts ORANGE',
      'materials.ts FIRE.c',
      'materials.ts FIRE_O.a',
    ]);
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
    expect(naming(/devicePixelRatio/), 'Size a canvas through fitView in view.ts.').toEqual([`${GAME}view.ts`]);
  });

  it('hands each level only its own slice of the run, never the figures', () => {
    expect(
      naming(/from '[^']*(?:storyFigures|figureFixtures|storyYear|projections)[^']*'/, levels),
      'A level is built from its StoryLevel; add what it needs to storyLevels.',
    ).toEqual([]);
  });

  it('opens every level module with where its design came from: a kit drop, or the issue it was designed in', () => {
    expect(
      levels
        .filter(({ source }) => !/^\/\/ (Ported from kit \d{4}-\d{2}-\d{2}|Designed in the repo \(#\d+\))/.test(source))
        .map(({ name }) => name),
    ).toEqual([]);
  });
});

describe('Bug run’s world', () => {
  const EXACT = new Set([
    'abs',
    'ceil',
    'clz32',
    'floor',
    'fround',
    'imul',
    'max',
    'min',
    'round',
    'sign',
    'sqrt',
    'trunc',
  ]);
  const replayed = sourcesOf('browser').filter(({ name }) =>
    ['src/web/sideQuest/bugRun/world.ts', 'src/shared/seededRandom.ts'].includes(name),
  );

  it('computes only what every engine computes to the same bit, so the service replays a round as it was played', () => {
    expect(replayed).toHaveLength(2);
    for (const { name, source } of replayed) {
      const inexact = [...source.matchAll(/\bMath\.(\w+)/g)].map(([, fn]) => fn).filter((fn) => !EXACT.has(fn ?? ''));
      expect(
        [...inexact, ...(source.includes('**') ? ['**'] : [])],
        `${name}: ECMAScript lets an engine approximate these, and Math.random is not replayed. Use ${[...EXACT].join(', ')}, + - * /.`,
      ).toEqual([]);
    }
  });
});

import { BG, HOT, mix, ORANGE, PINK, type Rgb, WHITE } from './palette';
import { CELL, smooth } from './stage';

const BARK: Rgb = [138, 106, 85];

const GLYPHS = {
  tree: ['...lx...', '..lxxd..', '..lxxd..', '.lxxxxd.', '.lxxxxd.', 'lxxxxxxd', '...bb...', '...bb...'],
  land: ['xxxxxlxx', 'xlxxxxxx', 'xxxxxxdx', 'xxxdxxxx', 'xxxxxxxx', 'xxxxxlxx', 'xdxxxxxx', 'xxxxxxxx'],
  rock: ['xxxxxxxx', 'xxxlxxxx', 'xxxxxxxx', 'dddxxxdd', 'xxxxxxxx', 'xlxxxxxx', 'xxxxxxxx', 'xxxxdddx'],
  crystal: ['...lx...', '..lxxd..', '.lxxxxd.', '.lxxxxd.', '.lxxxxd.', '.lxxxxd.', '..lxxd..', '...xd...'],
  stone: ['........', '..llll..', '.lxxxxd.', 'lxxxxxxd', 'lxxxxxxd', '.dxxxxd.', '..dddd..', '........'],
  person: ['.lxd.', '.lxd.', '..x..', 'lxxxd', '.lxd.', '.x.d.', '.x.d.'],
  flag: ['bll....', 'bxxxxx.', 'bxxxxxd', 'bxxxxd.', 'bxd....', 'b......', 'b......', 'b......', 'b......'],
  pennant: ['....llb', '.xxxxxb', 'dxxxxxb', '.dxxxxb', '....dxb', '......b', '......b', '......b', '......b'],
  wave: ['.lx....', 'x..d..x', '....xd.'],
  stalactite: ['xxxxx', 'lxxxd', 'lxxxd', '.lxd.', '.lxd.', '..x..', '..x..', '..d..'],
  cap: ['....ll....', '...lxxd...', '..lxxxxd..', '.lxxxxxxd.'],
  fire: ['...p...', '..pop..', '..ooo..', '.ohhho.', '.ohhho.', 'bbbbbbb'],
  flicker: ['..p....', '..pop..', '.oooo..', '.ohhho.', '.ohhho.', 'bbbbbbb'],
  gate: [
    '....llllllll....',
    '..llxxxxxxxxdd..',
    '.lxxxddddddxxxd.',
    '.lxxd......lxxd.',
    ...Array.from({ length: 11 }, () => 'lxxd........lxxd'),
    'dddd........dddd',
  ],
  slab: [
    '....xxxxxx....',
    '..xxxxxxxxxx..',
    '.xxxxxxxxxxxx.',
    ...Array.from({ length: 11 }, () => 'xxxxxxxxxxxxxx'),
    'dddddddddddddd',
  ],
} as const satisfies Record<string, readonly string[]>;

export type Sprite = keyof typeof GLYPHS;

export interface SpritePixel {
  x: number;
  y: number;
  ink: Rgb;
}

const inkOf = (char: string, colour: Rgb): Rgb | undefined => {
  switch (char) {
    case 'x':
      return colour;
    case 'l':
      return mix(colour, WHITE, 0.45);
    case 'd':
      return mix(colour, BG, 0.45);
    case 'b':
      return BARK;
    case 'o':
      return ORANGE;
    case 'h':
      return HOT;
    case 'p':
      return PINK;
    default:
      return undefined;
  }
};

export const spriteSize = (sprite: Sprite): { width: number; height: number } => {
  const rows = GLYPHS[sprite];
  return { width: rows[0]?.length ?? 0, height: rows.length };
};

export const spritePixels = (sprite: Sprite, colour: Rgb): SpritePixel[] =>
  GLYPHS[sprite].flatMap((row, y) =>
    [...row].flatMap((char, x) => {
      const ink = inkOf(char, colour);
      return ink ? [{ x, y, ink }] : [];
    }),
  );

const TILING: ReadonlySet<Sprite> = new Set(['land', 'rock']);

export const spriteSpan = (sprite: Sprite, size: number): number => (TILING.has(sprite) ? size / CELL : size);

export const spritePixel = (sprite: Sprite, size: number): number =>
  Math.max(1, (TILING.has(sprite) ? Math.ceil : Math.round)(spriteSpan(sprite, size) / spriteSize(sprite).width));

export const spriteForm = (
  previous: Sprite | undefined,
  current: Sprite | undefined,
  arrive: number,
): { sprite: Sprite; weight: number }[] =>
  [
    ...(previous ? [{ sprite: previous, weight: 1 - smooth(arrive / 0.3) }] : []),
    ...(current ? [{ sprite: current, weight: smooth((arrive - 0.55) / 0.35) }] : []),
  ].filter(({ weight }) => weight > 0.01);

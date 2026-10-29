import type { ArchetypeKey } from '../archetype';
import type { Rgb } from '../palette';

export const SCENE = { width: 112, height: 100, ground: 76 } as const;

export const SCENE_INKS: readonly Rgb[] = [
  [27, 26, 34],
  [42, 40, 56],
  [71, 66, 94],
  [111, 105, 144],
  [163, 159, 191],
  [238, 234, 251],
  [252, 109, 38],
  [255, 201, 166],
];

const NIGHT = 0;
const SHADE = 1;
const DUSK = 2;
const STONE = 3;
const MIST = 4;
const LIGHT = 5;
const ORANGE = 6;
const PEACH = 7;

export interface ScenePoint {
  x: number;
  y: number;
}

export interface BuilderScene {
  cells: Uint8Array;
  stars: readonly ScenePoint[];
}

const { width: W, height: H, ground: GY } = SCENE;

const STAR_SEED = 31;
const STAR_COUNT = 11;

const lcg = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
};

const painter = () => {
  const cells = new Uint8Array(W * H);
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H;
  const px = (x: number, y: number, c: number) => {
    const [cx, cy] = [Math.round(x), Math.round(y)];
    if (inside(cx, cy)) cells[cy * W + cx] = c;
  };
  const sky = (x: number, y: number, c: number) => {
    const [cx, cy] = [Math.round(x), Math.round(y)];
    if (inside(cx, cy) && cells[cy * W + cx] === NIGHT) cells[cy * W + cx] = c;
  };
  const rc = (x: number, y: number, w: number, h: number, c: number) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(x + i, y + j, c);
  };
  const ln = (fromX: number, fromY: number, toX: number, toY: number, c: number) => {
    let [x0, y0] = [Math.round(fromX), Math.round(fromY)];
    const [x1, y1] = [Math.round(toX), Math.round(toY)];
    const [dx, dy] = [Math.abs(x1 - x0), -Math.abs(y1 - y0)];
    const [sx, sy] = [x0 < x1 ? 1 : -1, y0 < y1 ? 1 : -1];
    let e = dx + dy;
    for (;;) {
      px(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * e;
      if (e2 >= dy) {
        e += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        e += dx;
        y0 += sy;
      }
    }
  };
  const dith = (x: number, y: number, w: number, h: number, c: number, phase = 0, onSky = false) => {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) if ((i + j + phase) % 2 === 0) (onSky ? sky : px)(x + i, y + j, c);
  };
  const disc = (cx: number, cy: number, r: number, c: number) => {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) px(cx + x, cy + y, c);
  };
  const ell = (cx: number, cy: number, rx: number, ry: number, c: number) => {
    for (let y = -ry; y <= ry; y++)
      for (let x = -rx; x <= rx; x++) if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1.04) px(cx + x, cy + y, c);
  };
  const ring = (cx: number, cy: number, r: number, t: number, c: number) => {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        const d = Math.sqrt(x * x + y * y);
        if (d <= r + 0.4 && d > r - t) px(cx + x, cy + y, c);
      }
  };
  const bricks = (x: number, y: number, w: number, h: number) => {
    rc(x, y, w, h, DUSK);
    for (let k = 0; 4 * k < h; k++) {
      rc(x, y + 4 * k, w, 1, SHADE);
      for (let i = (k % 2) * 3; i < w; i += 6) rc(x + i, y + 4 * k + 1, 1, 3, SHADE);
    }
  };
  const ground = (x0: number, x1: number, seed: number) => {
    const r = lcg(seed);
    for (let x = x0; x <= x1; x++) {
      px(x, GY, STONE);
      px(x, GY + 1, x % 4 < 2 ? STONE : DUSK);
      for (let y = GY + 2; y <= 90; y++) px(x, y, SHADE);
    }
    dith(x0, GY + 2, x1 - x0 + 1, 12, DUSK);
    for (let k = 0; k < (x1 - x0) / 9; k++) {
      const x = x0 + 3 + Math.floor(r() * (x1 - x0 - 8));
      const y = GY + 4 + Math.floor(r() * 8);
      px(x + 1, y, DUSK);
      rc(x, y + 1, 3, 1, DUSK);
      px(x + 1, y + 1, STONE);
    }
  };
  const hero = (x: number) => {
    rc(x + 1, GY - 8, 3, 3, PEACH);
    px(x + 3, GY - 7, NIGHT);
    rc(x, GY - 5, 5, 4, ORANGE);
    px(x + 1, GY - 1, ORANGE);
    px(x + 3, GY - 1, ORANGE);
    ln(x + 6, GY - 4, x + 6, GY - 9, MIST);
  };
  const small = (x: number) => {
    rc(x + 1, GY - 6, 2, 2, MIST);
    rc(x, GY - 4, 4, 3, STONE);
    px(x, GY - 1, STONE);
    px(x + 3, GY - 1, STONE);
  };
  const twinkles: (ScenePoint & { c: number })[] = [];
  const star = (x: number, y: number, c: number) => {
    for (const [dx, dy] of [
      [0, 0],
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const) {
      px(x + dx, y + dy, c);
      twinkles.push({ x: x + dx, y: y + dy, c });
    }
  };
  const night = () => {
    const r = lcg(STAR_SEED);
    for (let k = 0; k < STAR_COUNT; k++) {
      const x = 10 + Math.floor(r() * 84);
      const y = 10 + Math.floor(r() * 46);
      if (r() < 0.35) star(x, y, LIGHT);
      else if (r() < 0.6) star(x, y, MIST);
      else {
        px(x, y, STONE);
        twinkles.push({ x, y, c: STONE });
      }
    }
  };
  const scene = (): BuilderScene => ({
    cells,
    stars: twinkles.filter(({ x, y, c }) => inside(x, y) && cells[y * W + x] === c).map(({ x, y }) => ({ x, y })),
  });
  return { px, sky, rc, ln, dith, disc, ell, ring, bricks, ground, hero, small, night, scene };
};

type Painter = ReturnType<typeof painter>;

const guardian = (p: Painter) => {
  for (const [vx, dir] of [
    [16, 1],
    [96, -1],
  ] as const) {
    p.ln(vx, GY, vx, GY - 26, DUSK);
    p.ln(vx, GY - 26, vx + 6 * dir, GY - 31, DUSK);
    p.ln(vx + 6 * dir, GY - 31, vx + 10 * dir, GY - 26, DUSK);
    p.ln(vx + 10 * dir, GY - 26, vx + 9 * dir, GY - 20, DUSK);
    p.dith(vx - 2, GY - 30, 14, 8, SHADE, 0, true);
  }
  p.bricks(28, GY - 24, 14, 24);
  p.bricks(70, GY - 24, 14, 24);
  p.rc(28, GY - 26, 14, 2, STONE);
  p.rc(70, GY - 26, 14, 2, STONE);
  p.bricks(42, GY - 48, 28, 48);
  for (let i = 0; i < 4; i++) p.bricks(42 + i * 7, GY - 53, 5, 5);
  p.rc(42, GY - 48, 28, 2, STONE);
  p.ring(56, GY - 33, 7, 2, STONE);
  p.disc(56, GY - 33, 5, SHADE);
  ['xxxxx', 'xxxxx', 'xxxxx', '.xxx.', '..x..'].forEach((row, j) => {
    [...row].forEach((ch, i) => {
      if (ch === 'x') p.px(54 + i, GY - 37 + j, MIST);
    });
  });
  p.rc(49, GY - 19, 14, 19, STONE);
  p.rc(50, GY - 18, 12, 18, SHADE);
  p.disc(56, GY - 18, 6, SHADE);
  p.ring(56, GY - 18, 6, 1, STONE);
  for (let i = 51; i <= 61; i += 3) p.rc(i, GY - 22, 1, 22, STONE);
  p.rc(50, GY - 10, 12, 1, STONE);
  p.rc(55, GY - 27, 2, 2, MIST);
  for (const tx of [46, 66]) {
    p.rc(tx, GY - 13, 1, 8, DUSK);
    p.rc(tx - 1, GY - 17, 3, 3, ORANGE);
    p.px(tx, GY - 18, PEACH);
  }
  p.ground(6, 104, 5);
  p.hero(14);
};

const mentor = (p: Painter) => {
  for (const [vx, dir] of [
    [14, 1],
    [98, -1],
  ] as const) {
    p.ln(vx, GY, vx, GY - 30, DUSK);
    p.ln(vx, GY - 30, vx + 7 * dir, GY - 35, DUSK);
    p.ln(vx + 7 * dir, GY - 35, vx + 7 * dir, GY - 28, DUSK);
    p.ln(vx, GY - 22, vx - 6 * dir, GY - 26, DUSK);
    p.dith(vx - 3, GY - 36, 14, 10, SHADE, 0, true);
  }
  p.ground(6, 44, 9);
  p.ground(68, 104, 13);
  p.dith(45, GY + 4, 22, 16, SHADE);
  p.dith(46, GY + 9, 20, 10, DUSK, 1);
  for (let x = 44; x <= 68; x++) {
    p.px(x, GY, x % 6 < 3 ? STONE : DUSK);
    p.px(x, GY + 1, x % 6 < 3 ? DUSK : SHADE);
  }
  p.rc(43, GY - 7, 2, 8, DUSK);
  p.rc(67, GY - 7, 2, 8, DUSK);
  for (let x = 45; x < 67; x++) p.px(x, GY - 6 + Math.round(4 * Math.sin(((x - 45) / 21) * Math.PI)), STONE);
  p.rc(55, GY - 17, 2, 17, DUSK);
  p.rc(53, GY - 23, 6, 7, MIST);
  p.rc(54, GY - 22, 4, 5, SHADE);
  p.rc(55, GY - 21, 2, 3, ORANGE);
  p.px(55, GY - 22, PEACH);
  p.rc(53, GY - 24, 6, 1, STONE);
  for (let a = 0; a < 360; a += 15) {
    const x = 56 + 11 * Math.cos((a * Math.PI) / 180);
    const y = GY - 20 + 11 * Math.sin((a * Math.PI) / 180);
    if (Math.round(x + y) % 2 === 0) p.sky(x, y, DUSK);
  }
  p.hero(26);
  p.small(90);
};

const engine = (p: Painter) => {
  const gear = (cx: number, cy: number, r: number, teeth: number, rot: number, body: number, lit: number) => {
    for (let y = -r - 3; y <= r + 3; y++)
      for (let x = -r - 3; x <= r + 3; x++) {
        const d = Math.hypot(x, y);
        const a = Math.atan2(y, x);
        const tooth = (((((a - rot) / (2 * Math.PI)) * teeth) % 1) + 1) % 1;
        const on =
          (d <= r && d > r - 4) ||
          (d > r && d <= r + 2.4 && tooth < 0.5) ||
          (d > 2.2 && d < r - 4 && Math.abs(Math.sin(2 * (a - rot))) < 0.22) ||
          (d <= 3.4 && d >= 2);
        if (on) p.px(cx + x, cy + y, x + y < -r * 0.55 && d <= r ? lit : body);
      }
  };
  p.bricks(18, GY - 40, 10, 40);
  p.rc(17, GY - 42, 12, 3, STONE);
  for (const [sx, sy, sr, c] of [
    [23, GY - 48, 3, DUSK],
    [27, GY - 55, 4, DUSK],
    [22, GY - 63, 4, SHADE],
  ] as const)
    p.dith(sx - sr, sy - sr, sr * 2 + 1, sr * 2 + 1, c, 0, true);
  gear(42, 50, 13, 10, 0.2, STONE, MIST);
  gear(62, 36, 10, 8, 0.55, DUSK, STONE);
  gear(79, 33, 6, 6, 0.1, STONE, MIST);
  gear(63, 59, 8, 6, 0.3, DUSK, STONE);
  for (const [x, y] of [
    [52, 43],
    [54, 41],
    [51, 40],
    [53, 45],
  ] as const)
    p.px(x, y, ORANGE);
  p.px(52, 42, PEACH);
  p.rc(58, GY - 6, 40, 3, STONE);
  p.rc(58, GY - 3, 40, 1, SHADE);
  p.disc(60, GY - 4, 3, DUSK);
  p.disc(96, GY - 4, 3, DUSK);
  p.px(60, GY - 4, MIST);
  p.px(96, GY - 4, MIST);
  p.rc(68, GY - 13, 7, 7, DUSK);
  p.rc(68, GY - 13, 7, 1, STONE);
  p.rc(68, GY - 7, 7, 1, SHADE);
  p.rc(83, GY - 10, 6, 4, DUSK);
  p.rc(83, GY - 10, 6, 1, STONE);
  p.ground(6, 104, 21);
  p.hero(10);
};

const pioneer = (p: Painter) => {
  for (const x of [34, 52, 70]) p.rc(x, GY - 50, 1, 50, STONE);
  p.bricks(36, GY - 26, 34, 26);
  p.rc(52, GY - 26, 19, 7, NIGHT);
  p.rc(44, GY - 26, 4, 3, NIGHT);
  p.rc(40, GY - 19, 5, 6, SHADE);
  p.rc(60, GY - 19, 5, 6, SHADE);
  for (let k = 1; k <= 4; k++) {
    p.rc(34, GY - 12 * k, 37, 1, STONE);
    p.ln(34, GY - 12 * (k - 1), 52, GY - 12 * k, DUSK);
    p.ln(70, GY - 12 * (k - 1), 52, GY - 12 * k, DUSK);
  }
  p.rc(86, GY - 62, 4, 62, STONE);
  for (let y = GY - 60; y < GY; y += 4) {
    p.ln(86, y, 89, y + 4, DUSK);
    p.ln(89, y, 86, y + 4, DUSK);
  }
  p.rc(52, GY - 62, 50, 2, STONE);
  p.rc(96, GY - 62, 7, 5, DUSK);
  p.ln(52, GY - 62, 70, GY - 67, DUSK);
  p.ln(70, GY - 67, 88, GY - 62, DUSK);
  p.rc(58, GY - 60, 1, 23, DUSK);
  p.rc(56, GY - 37, 5, 2, STONE);
  p.rc(55, GY - 35, 7, 4, MIST);
  p.rc(55, GY - 35, 7, 1, LIGHT);
  p.rc(22, GY - 4, 6, 3, DUSK);
  p.rc(24, GY - 7, 6, 3, STONE);
  p.rc(22, GY - 4, 6, 1, STONE);
  p.ground(6, 104, 33);
  p.hero(11);
};

const refactorer = (p: Painter) => {
  p.rc(54, GY - 40, 4, 40, DUSK);
  p.px(54, GY - 30, STONE);
  p.px(54, GY - 20, STONE);
  p.rc(51, GY - 14, 3, 2, DUSK);
  p.px(51, GY - 14, LIGHT);
  p.rc(58, GY - 24, 3, 2, DUSK);
  p.px(60, GY - 24, LIGHT);
  p.rc(51, GY - 30, 3, 2, DUSK);
  p.px(51, GY - 30, LIGHT);
  for (const [cy, rx, ry] of [
    [GY - 20, 17, 5],
    [GY - 31, 13, 5],
    [GY - 42, 9, 5],
  ] as const) {
    p.ell(56, cy, rx, ry, STONE);
    p.ell(56, cy + 2, rx - 2, ry - 2, DUSK);
    p.dith(56 - rx + 2, cy - ry, (rx - 2) * 2, 3, MIST);
  }
  p.ell(56, GY - 52, 4, 3, STONE);
  p.dith(53, GY - 55, 7, 3, MIST);
  for (const [x, y] of [
    [40, GY - 2],
    [44, GY - 1],
    [68, GY - 2],
    [72, GY - 1],
    [48, GY - 1],
    [64, GY - 1],
  ] as const) {
    p.px(x, y, MIST);
    p.px(x + 1, y, LIGHT);
  }
  p.ln(80, GY - 42, 88, GY - 34, LIGHT);
  p.ln(88, GY - 42, 80, GY - 34, LIGHT);
  p.ring(78, GY - 31, 2, 1, MIST);
  p.ring(90, GY - 31, 2, 1, MIST);
  p.px(84, GY - 38, ORANGE);
  p.ground(6, 104, 41);
  p.hero(18);
};

const artisan = (p: Painter) => {
  p.disc(90, 24, 6, MIST);
  p.px(88, 22, STONE);
  p.px(92, 26, STONE);
  p.px(90, 21, STONE);
  p.ground(6, 66, 51);
  for (let y = GY; y <= 90; y++) for (let x = 67; x <= 104; x++) p.px(x, y, y === GY ? STONE : SHADE);
  for (let k = 0; k < 7; k++) p.rc(70 + (k % 2) * 5 + ((k * 3) % 9), GY + 2 + k * 2, 9, 1, k % 2 ? STONE : DUSK);
  p.dith(67, GY + 3, 38, 12, DUSK);
  p.rc(24, GY - 22, 32, 22, DUSK);
  for (let x = 26; x < 56; x += 4) p.rc(x, GY - 22, 1, 22, SHADE);
  for (let i = 0; i <= 11; i++) p.rc(20 + i, GY - 23 - i * 1.1, 41 - i * 2, 1.5, i < 1 ? MIST : STONE);
  for (let r = 0; r < 12; r++) p.rc(20 + r, GY - 23 - r, 41 - r * 2, 1, r === 0 ? MIST : STONE);
  p.rc(50, GY - 36, 5, 10, SHADE);
  p.rc(49, GY - 37, 7, 2, STONE);
  p.dith(49, GY - 44, 7, 6, DUSK, 0, true);
  p.dith(52, GY - 52, 8, 7, SHADE, 1, true);
  p.rc(30, GY - 16, 8, 7, PEACH);
  p.rc(33, GY - 16, 1, 7, SHADE);
  p.rc(30, GY - 13, 8, 1, SHADE);
  p.rc(44, GY - 14, 7, 14, SHADE);
  p.px(49, GY - 7, MIST);
  p.rc(60, GY - 16, 1, 16, DUSK);
  p.rc(58, GY - 21, 5, 5, MIST);
  p.rc(59, GY - 20, 3, 3, SHADE);
  p.px(60, GY - 19, ORANGE);
  p.rc(62, GY - 9, 6, 9, STONE);
  p.disc(65, GY - 12, 3, MIST);
  p.px(66, GY - 12, SHADE);
  p.rc(60, GY - 3, 9, 3, DUSK);
  p.hero(8);
};

const open = (p: Painter) => {
  p.ground(6, 104, 5);
  p.hero(14);
};

const SCENES: Record<ArchetypeKey, (p: Painter) => void> = {
  guardian,
  mentor,
  engine,
  pioneer,
  refactorer,
  artisan,
};

export const builderScene = (key: ArchetypeKey | null): BuilderScene => {
  const p = painter();
  p.night();
  (key ? SCENES[key] : open)(p);
  return p.scene();
};

export interface SceneCrop {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ScenePath {
  ink: Rgb;
  d: string;
}

export const scenePaths = ({ cells }: BuilderScene, { left, top, width, height }: SceneCrop): ScenePath[] => {
  const runs = SCENE_INKS.map((): string[] => []);
  for (let y = 0; y < height; y++) {
    let x = 0;
    while (x < width) {
      const ink = cells[(top + y) * W + left + x];
      let run = 1;
      while (x + run < width && cells[(top + y) * W + left + x + run] === ink) run++;
      runs[ink]?.push(`M${x} ${y}h${run}v1h-${run}z`);
      x += run;
    }
  }
  return runs.flatMap((parts, ink) => (parts.length ? [{ ink: SCENE_INKS[ink], d: parts.join('') }] : []));
};

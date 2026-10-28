import { BG, INK, MUTED_INK, mix, PEACH, PINK, PURPLE, type Rgb, SOFT_INK } from './palette';
import { hash2, rng } from './stageLayouts';

export type Backdrop = 'stars' | 'cells' | 'void' | 'forest';

export const BACKDROPS: readonly Backdrop[] = ['stars', 'cells', 'void', 'forest'];

export interface BackdropTile {
  size: number;
  inks: readonly Rgb[];
  pixels: Uint8Array;
}

const TILE = 128;

const wrap = (value: number) => ((value % TILE) + TILE) % TILE;

const blankTile = (inks: readonly Rgb[]): BackdropTile => ({ size: TILE, inks, pixels: new Uint8Array(TILE * TILE) });

const put = (tile: BackdropTile, x: number, y: number, ink: number) => {
  tile.pixels[wrap(y) * TILE + wrap(x)] = ink;
};

const dim = (colour: Rgb, strength: number): Rgb => mix(BG, colour, strength);

const PLUS = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const scatter = (seed: number, count: number) => {
  const draw = rng(seed);
  return Array.from({ length: count }, () => [Math.floor(draw() * TILE), Math.floor(draw() * TILE), draw()] as const);
};

const stars = (): BackdropTile => {
  const tile = blankTile([dim(MUTED_INK, 0.5), dim(INK, 0.75), dim(PEACH, 0.8)]);
  for (const [x, y] of scatter(11, 176)) put(tile, x, y, 1);
  for (const [x, y, draw] of scatter(17, 28)) {
    for (const [dx, dy] of PLUS) put(tile, x + dx, y + dy, dx || dy ? 1 : draw < 0.3 ? 3 : 2);
  }
  return tile;
};

const CELL_EVERY = 16;

const cells = (): BackdropTile => {
  const tile = blankTile([dim(PURPLE, 0.26), dim(PINK, 0.36)]);
  const centres: [number, number][] = [];
  for (let y = 0; y < TILE; y += CELL_EVERY) {
    for (let x = 0; x < TILE; x += CELL_EVERY) {
      centres.push([x + 3 + hash2(x, y + 11) * 10, y + 3 + hash2(x + 13, y) * 10]);
    }
  }
  const torus = (a: number, b: number) => {
    const d = Math.abs(a - b) % TILE;
    return Math.min(d, TILE - d);
  };
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      let first = Number.POSITIVE_INFINITY;
      let second = Number.POSITIVE_INFINITY;
      for (const [cx, cy] of centres) {
        const d = Math.hypot(torus(x, cx), torus(y, cy));
        if (d < first) [first, second] = [d, first];
        else if (d < second) second = d;
      }
      if (first < 1.2) put(tile, x, y, 2);
      else if (second - first < 1.1 && (x + y) % 2 === 0) put(tile, x, y, 1);
    }
  }
  return tile;
};

const voids = (): BackdropTile => {
  const tile = blankTile([dim(PURPLE, 0.3), dim(SOFT_INK, 0.4)]);
  for (const [x, y, draw] of scatter(23, 72)) put(tile, x, y, draw < 0.25 ? 2 : 1);
  return tile;
};

const PINE = ['..x..', '.xxx.', 'xxxxx', '.xxx.', 'xxxxx', '..t..'];

const forest = (): BackdropTile => {
  const tile = blankTile([dim(PURPLE, 0.26), dim(SOFT_INK, 0.24), dim(PEACH, 0.22)]);
  for (let row = 0; row < TILE / 16; row++) {
    for (let column = 0; column < TILE / 8; column++) {
      if (hash2(column, row + 23) < 0.3) continue;
      const left = column * 8 + (row % 2) * 4 + Math.floor(hash2(column, row) * 3);
      const top = row * 16 + Math.floor(hash2(column + 3, row) * 6);
      PINE.forEach((line, dy) => {
        [...line].forEach((mark, dx) => {
          if (mark === 'x') put(tile, left + dx, top + dy, dx <= 2 ? 2 : 1);
          else if (mark === 't') put(tile, left + dx, top + dy, 3);
        });
      });
    }
  }
  return tile;
};

export const drawBackdrop: Record<Backdrop, () => BackdropTile> = { stars, cells, void: voids, forest };

const tiles = new Map<Backdrop, BackdropTile>();

export const backdropTile = (backdrop: Backdrop): BackdropTile => {
  let tile = tiles.get(backdrop);
  if (!tile) {
    tile = drawBackdrop[backdrop]();
    tiles.set(backdrop, tile);
  }
  return tile;
};

export const backdropInk = ({ size, inks, pixels }: BackdropTile, x: number, y: number): Rgb | undefined => {
  const ink = pixels[(((y % size) + size) % size) * size + (((x % size) + size) % size)] ?? 0;
  return ink ? inks[ink - 1] : undefined;
};

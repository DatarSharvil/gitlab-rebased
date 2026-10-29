import { backdropInk, backdropTile } from '~/web/index/backdrop';
import { MEADOW_INKS } from '~/web/index/frames/meadowGround';
import { flushPixels, type PixelLayer, pixelLayerOf } from '~/web/index/groundLayers';
import { BG, CANDLE, css, LAVENDER, MONO, mix, type Rgb, STONE, TANUKI_ORANGE } from '~/web/index/palette';
import { roadColour, roadY, SPAN } from '~/web/index/road';
import { spritePixels } from '~/web/index/sprites';
import { checked, type GridPoint, smooth } from '~/web/index/stage';
import { hash2 } from '~/web/index/stageLayouts';
import { type CanvasOf, canvasSurface, type Layer } from '~/web/index/storyPainter';
import { type Gathering, held as isHeld, inkOf, shareOf } from './storyLights';

const NARROW = 760;
const COOLS_BY = 900;
const ROAD: Rgb = [58, 55, 71];
const MEADOW = MEADOW_INKS.evening;
const LAND: readonly Rgb[] = [
  mix(BG, MEADOW.grass, 0.7),
  MEADOW.grass,
  MEADOW.thicket,
  mix(MEADOW.thicket, MEADOW.blade, 0.3),
];
const HASH_INKS: readonly Rgb[] = [mix(STONE.face, BG, 0.35), mix(STONE.face, BG, 0.15)];
const HASH_SHAPES = [[[0, 0]], [[0, 0], [4, 1]], [[2, 0], [0, 3], [4, 3]]] as const;
const LAND_TEXTURE = new Map(spritePixels('land', LAND[3] ?? BG).map(({ x, y, ink }) => [`${x},${y}`, ink]));
const SPECKS = backdropTile('void');
const TRAVEL = 1.5;
const STAGGER = 0.7;
const FLASH = 0.18;
const POINTS = { wide: 20, narrow: 12 };
const IDLE = 18;
const REACH = 150;

const salted = (a: number, b: number, salt: number) => hash2(a + salt * 7919, b + salt * 104729);

const noise = (x: number, y: number, salt: number) => {
  const [x0, y0] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [smooth(x - x0), smooth(y - y0)];
  const [a, b, c, d] = [
    salted(x0, y0, salt),
    salted(x0 + 1, y0, salt),
    salted(x0, y0 + 1, salt),
    salted(x0 + 1, y0 + 1, salt),
  ];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
};

const fbm = (x: number, y: number) =>
  0.55 * noise(x / 22, y / 22, 3) + 0.3 * noise(x / 9, y / 9, 7) + 0.15 * noise(x / 4, y / 4, 11);

interface Hash extends GridPoint {
  ink: Rgb;
}

interface World {
  width: number;
  height: number;
  cell: number;
  narrow: boolean;
  cols: number;
  rows: number;
  from: number;
  to: number;
  rowAt: (x: number) => number;
  land: Uint8Array;
  hashes: Hash[];
  idle: Hash[];
  pixels?: PixelLayer;
}

const worldOf = (canvasOf: CanvasOf, width: number, height: number, before?: World): World => {
  const narrow = width < NARROW;
  const cell = narrow ? 5 : 6;
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const from = Math.round(cols * (narrow ? 0.06 : 0.08));
  const to = Math.round(cols * (narrow ? 0.94 : 0.92));
  const step = Math.round(cols * (narrow ? 0.52 : 0.44));
  const level = Math.round(rows * (narrow ? 0.82 : 0.78));
  const roads = [level, level + 3];
  const rowAt = (x: number) => Math.round(roadY(roads, x - step + SPAN / 2 - 0.5));

  const land = new Uint8Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (x > from - 6 && Math.abs(y - rowAt(x)) < 4) continue;
      const v = fbm(x, y + 400);
      if (v < 0.5) continue;
      land[y * cols + x] = v < 0.57 ? 1 : v < 0.66 ? 2 : 3;
    }
  }

  const hashes: Hash[] = [];
  for (let gy = 6; gy < rows - 4; gy += 14) {
    for (let gx = 2; gx < cols - 2; gx += 20) {
      const x = gx + Math.floor(salted(gx, gy, 9) * 10);
      const y = gy + Math.floor(salted(gx, gy, 8) * 6);
      const level = land[y * cols + x] ?? 0;
      if (!level || salted(gx, gy, 4) > (level >= 2 ? 0.55 : 0.25)) continue;
      const shape = HASH_SHAPES[Math.floor(salted(gx, gy, 6) * HASH_SHAPES.length)] ?? HASH_SHAPES[0];
      for (const [dx, dy] of shape) {
        const ink = HASH_INKS[salted(gx + dx, gy, 5) > 0.5 ? 1 : 0] ?? ROAD;
        hashes.push({ x: (x + dx) * cell, y: (y + dy) * cell, ink });
      }
    }
  }
  const idle = hashes.length
    ? Array.from({ length: IDLE }, (_, i) => hashes[Math.floor(salted(i, 3, 21) * hashes.length)] ?? hashes[0]!)
    : [];

  const pixels = pixelLayerOf(canvasOf, before?.pixels, cols, rows, cell);
  if (pixels) {
    const { data } = pixels.image;
    data.fill(0);
    const put = (at: number, colour: Rgb) => {
      data.set([colour[0], colour[1], colour[2], 255], at * 4);
    };
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const at = y * cols + x;
        const level = land[at] ?? 0;
        if (!level) {
          const speck = backdropInk(SPECKS, x, y);
          if (speck) put(at, mix(BG, speck, 0.5));
          continue;
        }
        const ink = LAND[level] ?? BG;
        if (level === 3) {
          const texture = LAND_TEXTURE.get(`${x % 8},${y % 8}`) ?? ink;
          put(at, checked(x, y) || x % 2 === 0 ? mix(ink, texture, 0.25) : (LAND[0] ?? BG));
        } else if (checked(x, y)) put(at, ink);
      }
    }
    Object.assign(pixels.box, { left: 0, top: 0, right: cols - 1, bottom: rows - 1 });
  }

  return { width, height, cell, narrow, cols, rows, from, to, rowAt, land, hashes, idle, pixels };
};

const hashFont = (cell: number) => `400 ${cell * 3}px ${MONO}`;

const groundLayersOf = (world: World): Layer[] => {
  const land = world.pixels && flushPixels(world.pixels, 1, 'source-over');
  const hashes: Layer = {
    draw: (context) => {
      context.font = hashFont(world.cell);
      context.textBaseline = 'middle';
      context.textAlign = 'center';
      for (const { x, y, ink } of world.hashes) {
        context.fillStyle = css(ink);
        context.fillText('#', x, y);
      }
    },
  };
  return land ? [land, hashes] : [hashes];
};

interface Light {
  from: GridPoint;
  delay: number;
  t: number;
  ink: Rgb;
  done: boolean;
}

export interface GroundCanvases {
  ground: HTMLCanvasElement;
  pointer: HTMLCanvasElement;
  lights: HTMLCanvasElement;
}

export interface GroundFrame {
  gathering: Gathering;
  now: number;
  still: boolean;
  pointer?: GridPoint;
  roadless?: boolean;
  lightless?: boolean;
}

export const newGround = (canvasOf: CanvasOf) => {
  let world: World | undefined;
  let surfaces: { ground: ReturnType<typeof canvasSurface>; lights: ReturnType<typeof canvasSurface> } | undefined;
  let lights: Light[] = [];
  let wave = 0;
  let shown = 0;
  let clock = 0;
  let flash = 0;
  let last: number | undefined;
  let following = '';
  let previous: Gathering['kind'] = 'rest';
  let pointedAt: string | undefined;

  const spawn = (set: number, of: number) => {
    if (!world) return;
    const { hashes, narrow, width, height } = world;
    wave += 1;
    lights = Array.from({ length: narrow ? POINTS.narrow : POINTS.wide }, (_, i) => ({
      from: hashes[Math.floor(salted(set * 97 + i, wave, 13) * hashes.length)] ?? { x: width / 2, y: height * 0.3 },
      delay: salted(set + wave * 31, i, 5) * STAGGER,
      t: 0,
      ink: inkOf(set, of),
      done: false,
    }));
  };

  const follow = (gathering: Gathering) => {
    const key = gathering.kind === 'sets' ? `sets:${gathering.done}:${gathering.of}` : gathering.kind;
    if (key === following) return;
    following = key;
    if (gathering.kind === 'sets') {
      spawn(gathering.done, gathering.of);
      if (gathering.held && previous !== 'sets') {
        for (const light of lights) light.t = light.delay + 0.5 + salted(light.from.x, light.from.y, 2) * 0.6;
      }
    } else lights = [];
    previous = gathering.kind;
  };

  const paintLights = (canvas: HTMLCanvasElement, gathering: Gathering, still: boolean, roadless: boolean) => {
    if (!world || !surfaces) return;
    if (roadless) {
      surfaces.lights(canvas.clientWidth, canvas.clientHeight, 1, []);
      return;
    }
    const { cell, from, to, rowAt, idle } = world;
    const at = (share: number) => {
      const x = Math.round(from + share * (to - from));
      return { x, y: rowAt(x) };
    };
    const head = at(shown);
    const of = 'of' in gathering ? gathering.of : 0;
    const draw = (context: CanvasRenderingContext2D) => {
      const fill = (x: number, y: number, colour: Rgb, alpha = 1, w = 1, h = 1) => {
        context.fillStyle = css(colour, alpha);
        context.fillRect(x * cell, y * cell, w * cell, h * cell);
      };
      for (let x = from; x <= to; x++) {
        const y = rowAt(x);
        const lit = x <= head.x && shown > 0;
        const t = (x - from) / Math.max(1, head.x - from);
        const colour = lit ? roadColour((1 - t) * COOLS_BY) : ROAD;
        const alpha = lit ? 0.5 + 0.5 * t : 1;
        fill(x, y, colour, alpha);
        const before = x > from ? rowAt(x - 1) : y;
        for (let between = Math.min(before, y) + 1; between < Math.max(before, y); between++) {
          fill(x, between, colour, alpha);
        }
        if (before !== y) fill(x, before, colour, alpha);
      }
      if (gathering.kind === 'sets' || gathering.kind === 'whole') {
        for (let set = 1; set < of; set++) {
          const marker = at(set / of);
          const on = set / of <= shown + 1e-6;
          fill(marker.x, marker.y - 2, on ? CANDLE : ROAD, on ? 0.9 : 1);
        }
      }

      if (gathering.kind === 'queued') {
        idle.forEach(({ x, y }, i) => {
          const on = still || Math.floor(clock / 0.45 + i * 1.7) % 3 !== 0;
          const colour = still || i % 3 ? LAVENDER : CANDLE;
          fill(Math.round(x / cell), Math.round(y / cell), colour, still ? 0.7 : on ? 0.85 : 0.25);
        });
      }

      if (gathering.kind === 'sets' && !still) {
        const target = { x: head.x * cell, y: head.y * cell };
        const along = (light: Light, lag: number) => {
          const k = smooth((light.t - light.delay - lag) / TRAVEL);
          return {
            k,
            x: Math.round((light.from.x + (target.x - light.from.x) * k) / cell),
            y: Math.round((light.from.y + (target.y - light.from.y) * k) / cell),
          };
        };
        for (const light of lights) {
          if (light.done) continue;
          const now = along(light, 0);
          fill(now.x, now.y, light.ink, light.t < light.delay ? 0.35 : 0.95);
          if (now.k > 0 && now.k < 1) {
            const trail = along(light, 0.06);
            fill(trail.x, trail.y, light.ink, 0.3);
          }
        }
      }

      const whole = gathering.kind === 'whole';
      const size = whole ? 4 : 2 + Math.round(2 * shown);
      const [hx, hy] = [head.x - Math.floor(size / 2), head.y - Math.floor(size / 2)];
      const ring = (out: number, colour: Rgb, alpha: number) => {
        context.strokeStyle = css(colour, alpha);
        context.lineWidth = 1;
        context.strokeRect(
          (hx - out) * cell + 0.5,
          (hy - out) * cell + 0.5,
          (size + 2 * out) * cell - 1,
          (size + 2 * out) * cell - 1,
        );
      };
      ring(1, TANUKI_ORANGE, 0.55);
      fill(hx, hy, flash > 0 ? CANDLE : TANUKI_ORANGE, 1, size, size);
      if (whole && (still || Math.floor(clock / 0.5) % 2 === 0)) ring(3, CANDLE, 0.35);
    };
    surfaces.lights(canvas.clientWidth, canvas.clientHeight, 1, [{ draw }]);
  };

  const paintPointer = (canvas: HTMLCanvasElement, pointer: GridPoint | undefined) => {
    const context = canvas.getContext('2d');
    if (!context || !world) return;
    const { width, height, cell, cols, rows, land, hashes } = world;
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    context.clearRect(0, 0, width, height);
    if (!pointer) return;
    context.font = hashFont(cell);
    context.textBaseline = 'middle';
    context.textAlign = 'center';
    for (const { x, y } of hashes) {
      const d = Math.hypot(x - pointer.x, y - pointer.y);
      if (d > REACH) continue;
      context.fillStyle = css(d < REACH * 0.4 ? CANDLE : LAVENDER, d < REACH * 0.4 ? 1 : d < REACH * 0.7 ? 0.7 : 0.4);
      context.fillText('#', x, y);
    }
    const reach = Math.ceil(REACH / cell);
    const [cx, cy] = [Math.round(pointer.x / cell), Math.round(pointer.y / cell)];
    for (let y = cy - reach; y <= cy + reach; y++) {
      for (let x = cx - reach; x <= cx + reach; x++) {
        if (x < 0 || y < 0 || x >= cols || y >= rows || !land[y * cols + x] || !checked(x, y)) continue;
        const d = Math.hypot(x - cx, y - cy) * cell;
        if (d > REACH) continue;
        context.fillStyle = css(LAVENDER, d < REACH * 0.4 ? 0.22 : d < REACH * 0.7 ? 0.13 : 0.06);
        context.fillRect(x * cell, y * cell, cell - 1, cell - 1);
      }
    }
  };

  const paint = (canvases: GroundCanvases, { gathering, now, still, pointer, roadless = false, lightless = false }: GroundFrame) => {
    const { clientWidth: width, clientHeight: height } = canvases.lights;
    if (!width || !height) return;
    surfaces ??= { ground: canvasSurface(canvases.ground), lights: canvasSurface(canvases.lights) };
    if (world?.width !== width || world.height !== height) {
      world = worldOf(canvasOf, width, height, world);
      surfaces.ground(width, height, 1, groundLayersOf(world));
      pointedAt = undefined;
      following = '';
    }
    const passed = last === undefined ? 0 : Math.min(Math.max(now - last, 0), 0.1);
    last = now;
    const held = isHeld(gathering);
    follow(gathering);
    if (lightless) lights = [];

    const want = shareOf(gathering);
    if (still || held || gathering.kind === 'rest' || gathering.kind === 'stopped') shown = want;
    else shown = Math.abs(want - shown) < 0.001 ? want : shown + (want - shown) * (1 - Math.exp(-passed * 3.2));

    if (!held && !still) {
      clock += passed;
      if (gathering.kind === 'sets' && !lightless) {
        let all = true;
        for (const light of lights) {
          if (light.done) continue;
          light.t += passed;
          if (light.t - light.delay >= TRAVEL) {
            light.done = true;
            flash = FLASH;
          } else all = false;
        }
        if (all) spawn(gathering.done, gathering.of);
      }
      if (flash > 0) flash -= passed;
    }
    paintLights(canvases.lights, gathering, still, roadless);

    const lifted = still ? undefined : pointer;
    const key = lifted ? `${Math.round(lifted.x)},${Math.round(lifted.y)}` : '';
    if (!held && key !== pointedAt) {
      pointedAt = key;
      paintPointer(canvases.pointer, lifted);
    }
  };

  const rebuild = () => {
    world = undefined;
  };

  return { paint, rebuild };
};

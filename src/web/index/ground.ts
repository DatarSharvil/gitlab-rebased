import { mix, type Rgb, shimmer } from './palette';
import { clamp, type FrameStage, type GridPoint, smooth, stageClears, stageGrounded } from './stage';
import { hash2 } from './stageLayouts';
import { stagePhases } from './timeline';

const bayer = (size: number): number[][] => {
  if (size === 1) return [[0]];
  const half = size / 2;
  const inner = bayer(half);
  const offsets = [
    [0, 2],
    [3, 1],
  ];
  return Array.from({ length: size }, (_, y) =>
    Array.from(
      { length: size },
      (_, x) => (inner[y % half]?.[x % half] ?? 0) * 4 + (offsets[y >= half ? 1 : 0]?.[x >= half ? 1 : 0] ?? 0),
    ),
  );
};

export const BAYER8 = Float32Array.from(bayer(8).flat(), (value) => (value + 0.5) / 64);

export const threshold = (x: number, y: number): number => BAYER8[((y & 7) << 3) | (x & 7)] ?? 0.5;

const wrap = (value: number, period: number) => ((value % period) + period) % period;

export const valueNoise = (x: number, y: number, period: number): number => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const at = (a: number, b: number) => hash2(wrap(a, period), wrap(b, period));
  const a = at(ix, iy);
  const b = at(ix + 1, iy);
  const c = at(ix, iy + 1);
  const d = at(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
};

interface GroundTile {
  cells: number;
  dots: { x: number; y: number; alpha: number }[];
  crosses: GridPoint[];
}

const TILE_CELLS = 64;

export const groundTile = (): GroundTile => {
  const dots: GroundTile['dots'] = [];
  const crosses: GridPoint[] = [];
  for (let y = 0; y < TILE_CELLS; y++) {
    for (let x = 0; x < TILE_CELLS; x++) {
      const cloud =
        0.5 * valueNoise(x / 16, y / 16, 4) +
        0.3 * valueNoise(x / 8 + 11, y / 8 + 5, 8) +
        0.2 * valueNoise(x / 4 + 3, y / 4 + 9, 16);
      if (cloud > 0.44 + (threshold(x, y) - 0.5) * 0.42) {
        dots.push({ x, y, alpha: clamp((cloud - 0.38) * 1.5) * 0.2 + 0.04 });
      }
      if (valueNoise(x / 8 + 30, y / 8 + 60, 8) > 0.68 && ((x + y) & 1) === 0) crosses.push({ x, y });
    }
  }
  return { cells: TILE_CELLS, dots, crosses };
};

type MeshAnchor = readonly [x: number, y: number, width: number, height: number, colour: Rgb, strength: number];

const ANCHORS: readonly MeshAnchor[] = [
  [0.2, 0.1, 0.1, 0.28, [32, 34, 150], 0.9],
  [0.33, 0.34, 0.09, 0.34, [52, 112, 198], 1.05],
  [0.4, 0.52, 0.09, 0.16, [116, 132, 176], 0.7],
  [0.52, 0.14, 0.15, 0.24, [230, 152, 130], 1],
  [0.51, 0.38, 0.13, 0.22, [216, 102, 120], 1.1],
  [0.69, 0.04, 0.06, 0.08, [104, 150, 160], 0.6],
  [0.5, 0.8, 0.11, 0.14, [38, 86, 174], 0.8],
  [0.6, 0.62, 0.1, 0.16, [96, 92, 172], 0.6],
  [0.97, 0.28, 0.07, 0.14, [142, 62, 174], 0.8],
  [0.93, 0.52, 0.12, 0.28, [198, 78, 166], 1.2],
  [0.77, 0.75, 0.09, 0.18, [104, 104, 196], 0.8],
  [0.87, 0.97, 0.11, 0.12, [236, 156, 124], 1],
  [0.03, 0.93, 0.08, 0.12, [172, 82, 172], 0.8],
  [0.1, 0.97, 0.07, 0.09, [60, 84, 176], 0.6],
];

const MESH = ANCHORS.map(([x, y, width, height, colour, strength], index) => ({
  x,
  y,
  width,
  height,
  colour,
  strength,
  f: 0.0085 + 0.0013 * ((index * 3) % 7),
  g: 0.009 + 0.0012 * ((index * 5) % 6),
  phase: index * 1.37,
}));

const TAU = 2 * Math.PI;

export interface FieldOptions {
  portrait: boolean;
}

interface Anchors {
  x: Float64Array;
  y: Float64Array;
  inverseWidth: Float64Array;
  inverseHeight: Float64Array;
}

const anchorsAt = (time: number, { portrait }: FieldOptions): Anchors => {
  const stretch = portrait ? 1.8 : 1;
  const anchors = {
    x: new Float64Array(MESH.length),
    y: new Float64Array(MESH.length),
    inverseWidth: new Float64Array(MESH.length),
    inverseHeight: new Float64Array(MESH.length),
  };
  MESH.forEach(({ x, y, width, height, f, g, phase }, index) => {
    anchors.x[index] = x + 0.03 * Math.sin(time * f * TAU + phase);
    anchors.y[index] = y + 0.03 * Math.sin(time * g * TAU + phase * 1.3);
    anchors.inverseWidth[index] = 1 / (width * stretch * 1.12 * (1 + 0.05 * Math.sin(time * g * TAU + phase)));
    anchors.inverseHeight[index] = 1 / (height * 1.04 * (1 + 0.05 * Math.sin(time * f * TAU + phase * 0.7)));
  });
  return anchors;
};

const sample = (
  anchors: Anchors,
  x: number,
  y: number,
  time: number,
  options: FieldOptions,
  out: number[],
): number[] => {
  const xw =
    x + 0.03 * Math.sin(TAU * y * 1.2 + time * 0.06) + 0.018 * Math.sin(TAU * (y * 2.6 + x * 0.8) - time * 0.045 + 1.3);
  const yw =
    y + 0.026 * Math.sin(TAU * x * 1.1 - time * 0.05 + 0.7) + 0.015 * Math.sin(TAU * (x * 2.3 - y * 0.6) + time * 0.04);
  let sum = 0;
  let r = 0;
  let g = 0;
  let b = 0;
  for (let index = 0; index < MESH.length; index++) {
    const dx = (xw - (anchors.x[index] ?? 0)) * (anchors.inverseWidth[index] ?? 0);
    const dy = (yw - (anchors.y[index] ?? 0)) * (anchors.inverseHeight[index] ?? 0);
    const distance = dx * dx + dy * dy;
    if (distance > 7) continue;
    const anchor = MESH[index];
    if (!anchor) continue;
    const weight = anchor.strength * Math.exp(-distance * 1.5);
    sum += weight;
    r += weight * anchor.colour[0];
    g += weight * anchor.colour[1];
    b += weight * anchor.colour[2];
  }
  if (sum <= 0.0005) {
    out[0] = out[1] = out[2] = 0;
    return out;
  }
  const brightness = options.portrait ? 0.62 : 1;
  const scale = ((sum / (sum + 0.55)) ** 1.6 * 1.28 * brightness) / sum;
  out[0] = Math.min(255, r * scale);
  out[1] = Math.min(255, g * scale);
  out[2] = Math.min(255, b * scale);
  return out;
};

export const meshColour = (x: number, y: number, time: number, options: FieldOptions): number[] =>
  sample(anchorsAt(time, options), x, y, time, options, [0, 0, 0]);

export const paintMesh = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  time: number,
  options: FieldOptions,
): void => {
  const anchors = anchorsAt(time, options);
  const colour = [0, 0, 0];
  let at = 0;
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      sample(anchors, (column + 0.5) / width, (row + 0.5) / height, time, options, colour);
      data[at] = Math.round(colour[0] ?? 0);
      data[at + 1] = Math.round(colour[1] ?? 0);
      data[at + 2] = Math.round(colour[2] ?? 0);
      data[at + 3] = 255;
      at += 4;
    }
  }
};

export const fieldFade = (y: number, mobile: boolean): number => {
  const top = mobile ? 0.88 : 0.84;
  return 1 - 0.76 * smooth((y - top) / (1.04 - top));
};

export const FIELD_LEVELS = 14;

export const ditherField = (data: Uint8ClampedArray, width: number, height: number, mobile: boolean): void => {
  const step = FIELD_LEVELS / 255;
  const level = 255 / FIELD_LEVELS;
  for (let row = 0; row < height; row++) {
    const fade = fieldFade(row / height, mobile);
    for (let column = 0; column < width; column++) {
      const at = (row * width + column) * 4;
      const dither = threshold(column, row) - 0.5;
      for (let channel = 0; channel < 3; channel++) {
        const q = Math.floor(Math.max(0, (data[at + channel] ?? 0) * fade - 5) * step * 1.02 + 0.5 + dither);
        data[at + channel] = q <= 0 ? 0 : q >= FIELD_LEVELS ? 255 : Math.round(q * level);
      }
    }
  }
};

export interface Glow {
  width: number;
  height: number;
  values: Float32Array;
}

export const createGlow = (width: number, height: number): Glow => ({
  width,
  height,
  values: new Float32Array(width * height),
});

const stampDisc = (
  glow: Glow,
  x: number,
  y: number,
  radius: number,
  strength: number,
  falloff: (v: number) => number,
) => {
  const { width, height, values } = glow;
  const left = Math.max(0, Math.floor(x - radius));
  const right = Math.min(width - 1, Math.ceil(x + radius));
  const top = Math.max(0, Math.floor(y - radius));
  const bottom = Math.min(height - 1, Math.ceil(y + radius));
  for (let row = top; row <= bottom; row++) {
    const dy = row - y;
    for (let column = left; column <= right; column++) {
      const dx = column - x;
      const distance = Math.sqrt(dx * dx + dy * dy);
      if (distance >= radius) continue;
      const value = falloff(1 - distance / radius) * strength;
      const at = row * width + column;
      if (value > (values[at] ?? 0)) values[at] = value;
    }
  }
};

const stampPath = (
  glow: Glow,
  from: GridPoint | undefined,
  to: GridPoint,
  radius: number,
  strength: number,
  spacing: number,
  falloff: (v: number) => number,
) => {
  const start = from ?? to;
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - start.x, to.y - start.y) / (radius * spacing)));
  for (let step = 1; step <= steps; step++) {
    const t = step / steps;
    stampDisc(glow, start.x + (to.x - start.x) * t, start.y + (to.y - start.y) * t, radius, strength, falloff);
  }
};

export const stampGlow = (glow: Glow, from: GridPoint, to: GridPoint, radius: number, strength: number): void =>
  stampPath(glow, from, to, radius, strength, 0.3, smooth);

export const decayGlow = (glow: Glow, factor: number | ((value: number) => number), floor: number): boolean => {
  const { values } = glow;
  let lit = false;
  for (let at = 0; at < values.length; at++) {
    const value = values[at] ?? 0;
    if (value <= 0) continue;
    const next = value * (typeof factor === 'number' ? factor : factor(value));
    if (next < floor) values[at] = 0;
    else {
      values[at] = next;
      lit = true;
    }
  }
  return lit;
};

export const litColour = (r: number, g: number, b: number, level: number, flash: boolean): Rgb => {
  const gain = 1 + 1.2 * level;
  const lift = (channel: number) => {
    const lit = Math.min(255, channel * gain + 14 * level);
    return Math.round(flash ? lit + (255 - lit) * 0.55 : lit);
  };
  return [lift(r), lift(g), lift(b)];
};

export interface WakeTrack {
  glow: Glow;
  last?: GridPoint;
}

const WAKE_JUMP = 120;

export const stampWake = (track: WakeTrack, at: GridPoint, strength: number, time: number, mayRest: boolean): void => {
  let { last } = track;
  let distance = last ? Math.hypot(at.x - last.x, at.y - last.y) : 0;
  if (distance > WAKE_JUMP) {
    last = undefined;
    distance = 0;
  }
  track.last = { ...at };
  const resting = distance < 0.2;
  if (resting && !mayRest) return;
  const radius = resting ? 3.2 : 3.8 + Math.min(2.2, distance * 0.1);
  const power = resting ? (0.26 + 0.1 * Math.sin(time * 3.1)) * strength : 0.4 * strength;
  stampPath(track.glow, last, at, radius, power, 0.4, (v) => v ** 1.4);
  if (!resting) return;
  const tick = (time * 26) | 0;
  const { width, height, values } = track.glow;
  for (let spark = 0; spark < 2; spark++) {
    const angle = hash2(tick * 7 + spark, 11) * TAU;
    const reach = 3.1 + hash2(tick * 5 + spark, 17) * 5.4;
    const x = Math.round(at.x + Math.cos(angle) * reach);
    const y = Math.round(at.y + Math.sin(angle) * reach);
    if (x < 0 || x >= width || y < 0 || y >= height) continue;
    const index = y * width + x;
    if (1.1 * strength > (values[index] ?? 0)) values[index] = 1.1 * strength;
  }
};

const WAKE_INK: Rgb = [255, 240, 224];

export const wakeColour = (x: number, y: number, level: number, time: number, sparkle: boolean): Rgb => {
  if (level > 0.9 || sparkle) return [255, 255, 255];
  const tint = mix(WAKE_INK, shimmer(x * 0.011 + y * 0.008 + time * 0.12, 0.3), 0.5);
  const gain = 0.55 + 0.45 * Math.min(1, level);
  return [tint[0] * gain, tint[1] * gain, tint[2] * gain];
};

export interface PointerGlow extends GridPoint {
  intensity: number;
}

const easeOver = (rate: number, frames: number): number => 1 - (1 - rate) ** frames;

export const followPointer = (state: PointerGlow, target: GridPoint | undefined, frames = 1): PointerGlow => {
  const glide = easeOver(0.4, frames);
  return {
    x: target ? state.x + (target.x - state.x) * glide : state.x,
    y: target ? state.y + (target.y - state.y) * glide : state.y,
    intensity: state.intensity + ((target ? 1 : 0) - state.intensity) * easeOver(target ? 0.4 : 0.08, frames),
  };
};

const HAIRLINES = 4;

export const hairlines = (width: number, pointer: PointerGlow | undefined): { x: number; glow: number }[] =>
  Array.from({ length: HAIRLINES }, (_, index) => {
    const x = Math.round(width * (0.114 + 0.258 * index)) + 0.5;
    const glow = pointer ? pointer.intensity * smooth(1 - Math.abs(pointer.x - x) / (width * 0.129)) : 0;
    return { x, glow };
  });

interface GroundLevel {
  level: number;
  light: number;
  wake: number;
  rest: boolean;
}

export const groundLevel = (
  stages: readonly (FrameStage | undefined)[],
  frame: number,
  progress: number,
): GroundLevel => {
  const level = atmosphere(stages, frame, progress);
  if (!stageClears(stages[frame])) return level;
  const kept = 1 - smooth(stagePhases(progress).hop);
  return { ...level, level: level.level * kept, light: level.light * kept, wake: level.wake * kept };
};

const atmosphere = (stages: readonly (FrameStage | undefined)[], frame: number, progress: number): GroundLevel => {
  if (stageGrounded(stages[frame])) {
    const scrolled = smooth((progress - 0.03) / 0.28);
    return {
      level: 1 - 0.55 * smooth((progress - 0.05) / 0.95),
      light: 1 - scrolled,
      wake: scrolled,
      rest: true,
    };
  }
  if (stageGrounded(stages[frame - 1]))
    return { level: 0.45 * (1 - smooth(progress / 0.85)), light: 0, wake: 1, rest: true };
  return { level: 0, light: 0, wake: 1, rest: false };
};

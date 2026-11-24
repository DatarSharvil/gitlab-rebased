import { hexRGB } from '../../components/hex';

export type Hex = string;

export const TAU = Math.PI * 2;

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));

export const lerp = (from: number, to: number, t: number) => from + (to - from) * t;

export const eo = (t: number) => 1 - (1 - clamp(t)) ** 3;

export const eio = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export const eback = (t0: number) => {
  const t = clamp(t0);
  return 1 + 2.25 * (t - 1) ** 3 + 1.25 * (t - 1) ** 2;
};

const hexOf = (channels: readonly number[]): Hex =>
  `#${channels.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`;

export const mixc = (from: Hex, to: Hex, t: number): Hex => {
  const a = hexRGB(from);
  const b = hexRGB(to);
  return hexOf(a.map((value, index) => value + ((b[index] ?? 0) - value) * clamp(t)));
};

export const rgba = (hex: Hex, alpha: number) => {
  const [r, g, b] = hexRGB(hex);
  return `rgba(${r},${g},${b},${alpha})`;
};

const s2l = (channel: number) => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const l2s = (c: number) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

type Lch = [number, number, number];

export const fromLCH = ([L, C, h]: Lch): Hex => {
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return hexOf([r, g, bb].map((value) => Math.min(255, Math.max(0, l2s(value)))));
};

export const toLCH = (hex: Hex): Lch => {
  const [r, g, b] = hexRGB(hex).map(s2l) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(a, bb), Math.atan2(bb, a)];
};

export const mixLCH = (from: Hex, to: Hex, t: number): Hex => {
  const a = toLCH(from);
  const b = toLCH(to);
  let dh = b[2] - a[2];
  if (dh > Math.PI) dh -= TAU;
  if (dh < -Math.PI) dh += TAU;
  if (a[1] < 0.01) a[2] = b[2];
  if (b[1] < 0.01) b[2] = a[2];
  return fromLCH([lerp(a[0], b[0], t), lerp(a[1], b[1], t), a[2] + dh * t]);
};

const HOLO = Array.from({ length: 64 }, (_, i) => {
  let u = i / 32;
  if (u > 1) u = 2 - u;
  return fromLCH([0.8, 0.13, ((250 + u * 170) * Math.PI) / 180]);
});

export const HC = (i: number, time: number): Hex =>
  HOLO[(((Math.floor(i * 2 + time * 18) % 64) + 64) % 64) | 0] ?? '#000000';

// Bit-cluster's Heat ramp past its neutral rim: purple 600, red 500, orange 400, then the orange 200 highlight.
const HEAT = ['#6a54c0', '#de1d4b', '#e95f21', '#f7b951'] as const;
/** Heat at a cell and time, running up the ramp and back down so the cycle has no seam. */
export const heatAt = (i: number, time: number): Hex => {
  const at = ((((i * 2 + time * 18) % 64) + 64) % 64) / 32;
  const up = (at > 1 ? 2 - at : at) * (HEAT.length - 1);
  const step = Math.min(Math.floor(up), HEAT.length - 2);
  return mixc(HEAT[step] ?? HEAT[0], HEAT[step + 1] ?? HEAT[0], up - step);
};

export const ORANGE: Hex = '#fb8017';

export const Vb = [
  '#0b0c22',
  '#141638',
  '#1d2153',
  '#292d6a',
  '#36397f',
  '#484a97',
  '#5c5cae',
  '#7872c2',
  '#968fd3',
  '#b3ade2',
  '#d2cdee',
  '#f7f7f5',
] as const;

export const BR = {
  orange: ORANGE,
  gold: '#f7b951',
  glow: '#fada9c',
  lilac: '#a997e1',
  violet: '#7862c8',
  coral: '#fc7988',
  bone: '#f7f7f5',
  blue: '#64a7e9',
  mint: '#84d4b6',
  red: '#de1d4b',
} as const;

export interface LightKey {
  a: Hex;
  b: Hex;
  c: Hex;
  d: Hex;
}

export const MOSS = ['#1f3a4e', '#2d5a68', '#448a8c', '#66b0a4'] as const;
export const AMB: LightKey = { a: '#f7b951', b: '#fada9c', c: '#a87258', d: '#5a3a2e' };
export const DAWN: LightKey = { a: '#fc7988', b: '#fada9c', c: '#c25a6e', d: '#5a3270' };
export const COLD: LightKey = { a: '#a997e1', b: '#e1daf7', c: '#5b46b8', d: '#2a1f5a' };
export const GRN: LightKey = { a: '#84d4b6', b: '#d2f4e4', c: '#2a7a6a', d: '#143a34' };

export interface Material {
  t: Hex;
  f: Hex;
  s: Hex;
  edge: Hex;
  seam: Hex;
}

export const WOOD: Material = { t: '#6a5a7a', f: '#3e3350', s: '#2a2238', edge: '#a898b8', seam: '#4e4260' };
export const STONE: Material = { t: Vb[9], f: Vb[6], s: Vb[4], edge: Vb[11], seam: Vb[7] };
export const GROUND: Material = { t: Vb[6], f: Vb[4], s: Vb[3], edge: Vb[8], seam: Vb[5] };
export const TERR: Material = { t: Vb[6], f: Vb[3], s: Vb[2], edge: Vb[8], seam: Vb[4] };

export interface Foliage {
  o: Hex;
  d: Hex;
  m: Hex;
  l: Hex;
  t: Hex;
}

export interface Trunk {
  o: Hex;
  d: Hex;
  m: Hex;
}

export const NIGHT_V: Foliage = { o: '#090a1e', d: '#10163a', m: '#192756', l: '#28407a', t: '#4f7cae' };
export const TRK_N: Trunk = { o: '#07081c', d: '#111334', m: '#1f2350' };
export const DAWN_V: Foliage = { o: '#1a1430', d: '#352452', m: '#56397a', l: '#8a5c96', t: '#d08aa0' };
export const SKY_N2 = ['#15163e', '#1d2153', '#362676', '#5b46b8', '#7862c8', '#a997e1'] as const;
export const TRK_D: Trunk = { o: '#140e26', d: '#221a3a', m: '#3a2e52' };

export const B = {
  ultra: '#1d2153',
  ink: '#0d0e2c',
  v900: '#2a1f5a',
  v800: '#362676',
  v600: '#5b46b8',
  v500: '#7862c8',
  v300: '#a997e1',
  v200: '#c9beef',
  v100: '#e1d8f9',
  b900: '#1f3a86',
  b700: '#27599f',
  b600: '#2566b5',
  b400: '#3f8edd',
  b300: '#64a7e9',
  b200: '#9dc8f2',
  o500: ORANGE,
  o600: '#e95f21',
  o400: '#fc8f5b',
  o300: '#fdb48e',
  o100: '#fde6d4',
  r600: '#c52042',
  r500: '#de1d4b',
  r300: '#fc7988',
  r200: '#fdb1be',
  gold: '#f7b951',
  sand: '#fada9c',
  mint: '#84d4b6',
  bone: '#f7f7f5',
  plum: '#7a3a6e',
  steel: '#3a4a7e',
} as const;

export interface Family {
  sky: readonly Hex[] | null;
  acc: Hex;
  haze: Hex;
  horizon: Hex;
  card: Hex;
  water?: Hex;
  wash?: Hex;
}

export const FAM: Readonly<Partial<Record<number, Family>>> = {
  1: { sky: [B.ink, B.ultra, B.b900, B.b700], acc: B.b300, haze: B.b700, horizon: B.b900, card: B.b900 },
  2: {
    sky: [B.ink, B.ultra, B.v900, B.v600, B.v500],
    acc: B.v300,
    haze: '#2a2e62',
    water: B.v800,
    horizon: B.v500,
    card: B.v900,
  },
  3: {
    sky: [B.ultra, B.v800, B.v500, B.v300, B.b200],
    acc: B.gold,
    haze: B.v300,
    water: B.b900,
    horizon: B.b200,
    card: B.v600,
  },
  4: {
    sky: ['#121640', B.ultra, B.b900, B.b700, B.b600, B.b400],
    acc: B.mint,
    haze: B.b600,
    water: B.b700,
    horizon: B.b400,
    card: B.b900,
  },
  5: { sky: [B.v900, B.v600, B.v500], acc: B.v300, haze: B.v600, horizon: B.v600, card: B.v800 },
  6: { sky: [B.ultra, B.v600, B.v300, B.r300, B.o300], acc: B.r300, haze: '#8a5a80', horizon: B.o300, card: B.r600 },
  7: { sky: [B.ultra, B.v800, B.plum, B.r600, B.o600], acc: B.o500, haze: B.plum, horizon: B.o600, card: B.plum },
  8: {
    sky: [B.ink, B.ultra, B.v800, B.v500, B.gold],
    acc: B.gold,
    haze: B.v800,
    horizon: B.gold,
    wash: '#6a4a7e',
    card: B.ultra,
  },
  9: { sky: null, acc: B.sand, haze: '#4a3a6e', horizon: B.v500, card: '#5a3270' },
  10: {
    sky: [B.v800, B.v500, B.r300, B.o500, B.gold],
    acc: B.gold,
    haze: B.r300,
    water: B.plum,
    horizon: B.gold,
    wash: '#9a5a66',
    card: B.r600,
  },
  11: { sky: [B.ultra, B.gold], acc: B.gold, haze: B.gold, horizon: '#4e3f70', card: B.ultra },
  12: { sky: [B.v600, B.v300, B.bone], acc: B.v300, haze: B.v300, horizon: B.v200, card: B.v600 },
  13: { sky: [B.v900, B.v500, B.bone], acc: B.v200, haze: B.v500, horizon: B.v300, card: B.v900 },
  14: { sky: [B.bone, B.o300, B.o500, B.o600], acc: B.o500, haze: B.o300, horizon: B.o300, card: B.o600 },
};

// Ported from kit 2026-11-08: the gate field before sign-in, the beam over the breathing grid (game.js 1333-1393).
import { hexRGB } from '../../components/hex';
import { angleOf, beamField, breathing, type Cells, cellsOf, GR, GSTOPS, LUT_SIZE, lutOf } from './gateField';
import { bay, type CanvasOf, contextOf, ditherV, makeShimmer } from './kitDither';
import { clamp, type Hex, mixLCH, rgba, TAU } from './kitPalette';
import type { G2 } from './paint';

const BASE_RAMP = ['#141318', '#1a191f', '#211f27', '#24222a', '#1c1b21'];
const BLOCK = '#6f6b78';
const PHASES = 12;
const UNLIT = 255;
const LIVE: readonly [stop: number, from: Hex, to: Hex, period: number, offset: number][] = [
  [4, '#c97aa8', '#dc6a94', 9.5, 0],
  [8, '#7f84d6', '#9db0f5', 12.5, 2.1],
];

type RGB = readonly [number, number, number];

export interface GateLogin {
  W: number;
  H: number;
  base: HTMLCanvasElement;
  beam: HTMLCanvasElement;
  cells: Cells;
  shimmer: HTMLCanvasElement;
  index: { k: Uint8Array; warm: Uint8Array; phase: Uint8Array; image: ImageData };
  warm: RGB[];
  frames: number;
  painted: 'still' | 'moving' | undefined;
}

export interface GateMoment {
  T: number;
  still: boolean;
}

export const gateLogin = (canvasOf: CanvasOf, W: number, H: number): GateLogin => {
  const base = ditherV(canvasOf, W, H, BASE_RAMP, 7, 2);
  const g = contextOf(base);
  g.globalAlpha = 0.45;
  g.drawImage(makeShimmer(canvasOf, W, H, '#9a96a3'), 0, 0);
  g.globalAlpha = 1;
  const beam = canvasOf(W, H);
  const N = W * H;
  const index = {
    k: new Uint8Array(N),
    warm: new Uint8Array(N),
    phase: new Uint8Array(N),
    image: contextOf(beam).createImageData(W, H),
  };
  const field = beamField(W, H);
  const ang = angleOf(W, H);
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  const run = Math.hypot(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const { s, w } = field(x, y);
      if (clamp((GR - Math.abs(s)) / (GR - 0.55)) <= bay(x + 1, y + 3)) {
        index.k[i] = UNLIT;
        continue;
      }
      const v = ((clamp(s / GR, -1, 1) + 1) / 2) * (LUT_SIZE - 1);
      const lo = Math.floor(v);
      index.k[i] = Math.min(LUT_SIZE - 1, lo + (v - lo > bay(x, y) ? 1 : 0));
      index.warm[i] = w > bay(x + 2, y + 1) ? 1 : 0;
      const along = ((x - W * 0.5) * dx + (y - H * 0.5) * dy) / run;
      index.phase[i] = Math.max(0, Math.min(PHASES - 1, Math.floor((along + 0.5) * PHASES)));
    }
  return {
    W,
    H,
    base,
    beam,
    cells: cellsOf(W, H),
    shimmer: makeShimmer(canvasOf, W, H, '#f7f7f5'),
    index,
    warm: lutOf(GSTOPS.warm).map(hexRGB),
    frames: 0,
    painted: undefined,
  };
};

const liveLut = (T: number, phase: number, still: boolean): RGB[] => {
  const stops = GSTOPS.cool.map(([at, colour]): [number, Hex] => [at, colour]);
  for (const [stop, from, to, period, offset] of LIVE) {
    const t = still ? 0.5 : 0.5 + 0.5 * Math.sin((T * TAU) / period + offset + phase * TAU);
    const entry = stops[stop];
    if (entry) entry[1] = mixLCH(from, to, t);
  }
  return lutOf(stops).map(hexRGB);
};

const paintBeam = (gate: GateLogin, T: number, still: boolean) => {
  const { k, warm, phase, image } = gate.index;
  const luts = Array.from({ length: PHASES }, (_, p) => liveLut(T, p / PHASES, still));
  const d = image.data;
  for (let i = 0, o = 0; i < k.length; i++, o += 4) {
    const kk = k[i] ?? UNLIT;
    if (kk === UNLIT) {
      d[o + 3] = 0;
      continue;
    }
    const c = (warm[i] ? gate.warm : luts[phase[i] ?? 0])?.[kk] ?? [0, 0, 0];
    d[o] = c[0];
    d[o + 1] = c[1];
    d[o + 2] = c[2];
    d[o + 3] = 255;
  }
  const g = contextOf(gate.beam);
  g.putImageData(image, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = 0.5;
  g.drawImage(gate.shimmer, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  gate.painted = still ? 'still' : 'moving';
};

export const drawGate = (X: G2, gate: GateLogin, { T, still }: GateMoment) => {
  const { cell, cols, rows, th0 } = gate.cells;
  X.setTransform(1, 0, 0, 1, 0, 0);
  X.drawImage(gate.base, 0, 0);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      if ((th0[y * cols + x] ?? 0) < 0.35) continue;
      X.fillStyle = rgba(BLOCK, breathing(gate, x, y, T, still));
      X.fillRect(x * cell + 1, y * cell + 1, cell - 2, cell - 2);
    }
  if (still ? gate.painted !== 'still' : !(gate.frames++ & 1) || gate.painted !== 'moving') paintBeam(gate, T, still);
  X.drawImage(gate.beam, 0, 0);
};

export const gateStill = (canvasOf: CanvasOf, W: number, H: number): HTMLCanvasElement => {
  const frame = canvasOf(W, H);
  drawGate(contextOf(frame), gateLogin(canvasOf, W, H), { T: 0, still: true });
  return frame;
};

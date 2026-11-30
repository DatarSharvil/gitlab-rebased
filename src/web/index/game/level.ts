import type { LevelId } from '../storyLevels';
import type { CanvasOf } from './kitDither';
import type { Hex } from './kitPalette';
import type { G2 } from './paint';
import type { RunnerSound } from './runnerSound';
import type { View } from './view';

export interface Plat {
  x: number;
  y: number;
  w: number;
  g?: boolean;
  solid?: boolean;
  noRespawn?: boolean;
}

export interface Point {
  x: number;
  y: number;
}

export interface Pad {
  x: number;
  y: number;
  w: number;
}

export interface PadRun {
  x0: number;
  x1: number;
  y: number;
}

export interface Collectible {
  x: number;
  y: number;
  ledgeY: number;
  seed: number;
  got: boolean;
  seen: number;
  i: number;
}

export interface Emitter {
  x: number;
  y: number;
  r: number;
  rate: number;
  c: Hex;
  acc?: number;
}

export interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  ttl: number;
  p: number;
  c: Hex;
}

export interface Splash {
  x: number;
  t: number;
}

export interface Tip<P = unknown> {
  id: string;
  x: number;
  y: number;
  key: string;
  touchKey: string;
  text: string;
  done: (play: P) => boolean;
  ready?: (play: P) => boolean;
}

export interface Paint {
  X: G2;
  W: number;
  H: number;
  T: number;
  canvasOf: CanvasOf;
  sprites: Map<string, HTMLCanvasElement | CanvasPattern>;
}

export interface Frame<P> extends Paint {
  cx: number;
  cy: number;
  play: P;
}

export interface Built {
  mid?: HTMLCanvasElement;
  under?: HTMLCanvasElement;
  stacks?: HTMLCanvasElement;
  wat?: HTMLCanvasElement;
  horizon?: Hex;
  wash?: Hex;
}

export interface LevelGeometry {
  LW: number;
  LH: number;
  HOR: number;
  PY: number;
  plats: Plat[];
  spawn: Point;
  pad: Pad;
  padRun?: PadRun;
  collectible: Collectible | null;
  emit: Emitter[];
  tips?: Tip[];
  xmax?: number;
  padOff?: boolean;
}

export interface LevelState {
  geometry: LevelGeometry;
  motes: Mote[];
  done: boolean;
  fall: number;
  fT: number;
  splash: Splash | null;
  dimK: number;
  built: Built | null;
}

export interface LevelPlay<P> extends LevelState {
  readonly id: LevelId;
  readonly kitId: number;
  readonly name: string;
  readonly moteN: number;
  /** The loop that plays under the level for as long as the reader is in it. */
  readonly ambient?: RunnerSound;
  /** How much of its volume the ambient loop plays at, from 0 to 1, where a level pulls its music back. */
  ambientShare?: number;
  /** A second loop over the ambient one, and how much of its volume it plays at as the level goes on, from 0 to 1. */
  readonly layer?: RunnerSound;
  layerShare?: number;
  counted?: number;
  flare?: number;
  reveal?: string;
  captionHeld?: boolean;
  layout: (H: number) => LevelGeometry;
  build: (canvasOf: CanvasOf, view: Pick<View, 'W' | 'H'>) => Built;
  step: (dt: number, play: P) => void;
  back: (frame: Frame<P>) => void;
  live: (g: G2, frame: Frame<P>) => void;
  glow: (frame: Frame<P>) => void;
  fg: (frame: Frame<P>) => void;
  atm: (frame: Frame<P>) => void;
}

export const COLLECTIBLES = [
  { name: 'Boot chip', seed: 13, kitId: 1 },
  { name: 'Issue stub', seed: 21, kitId: 2 },
  { name: 'Glow lily', seed: 47, kitId: 4 },
  { name: 'Tape reel', seed: 56, kitId: 5 },
  { name: 'Heart', seed: 104, kitId: 10 },
  { name: 'Camp key', seed: 72, kitId: 7 },
  { name: 'Waylight', seed: 34, kitId: 8 },
  { name: 'Summit flag', seed: 91, kitId: 9 },
  { name: 'Canal drop', seed: 126, kitId: 12 },
] as const;

export const runSlots = (runKits?: readonly number[]): number[] =>
  COLLECTIBLES.flatMap(({ kitId }, i) => (!runKits || runKits.includes(kitId) ? [i] : []));

export const collectibleIndex = (kitId: number) => COLLECTIBLES.findIndex((collectible) => collectible.kitId === kitId);

export const floorBelow = (plats: readonly Plat[], x: number, y0: number, y1: number): number | null => {
  let best: number | null = null;
  for (const p of plats) {
    if (x < p.x - 4 || x > p.x + p.w + 4) continue;
    if (p.y >= y0 - 0.5 && p.y <= y1 + 0.5 && (best === null || p.y < best)) best = p.y;
  }
  return best;
};

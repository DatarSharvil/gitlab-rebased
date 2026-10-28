import { mix, type Rgb, WHITE } from './palette';
import {
  type CellTarget,
  clamp,
  type FrameStage,
  type GridPoint,
  lerp,
  type StageGeometry,
  smooth,
  smoother,
  stageCentreX,
} from './stage';
import { hash2 } from './stageLayouts';
import { SETTLED, stagePhases } from './timeline';

const STAGGER = 0.3;

const ARRIVAL = 0.7;

export const stagger = (index: number): number => hash2(index, 7) * STAGGER;

const blank = (): CellTarget => ({ x: 0, y: 0, scale: 0, alpha: 0, colour: [0, 0, 0] });

export const blendCells = (
  from: readonly CellTarget[] | undefined,
  to: readonly CellTarget[],
  arrive: number,
  out: CellTarget[],
  haste = 1,
): CellTarget[] => {
  out.length = to.length;
  to.forEach((target, index) => {
    const start = from?.[index];
    const e = smoother((arrive * haste - stagger(index)) / ARRIVAL);
    const cell = out[index] ?? blank();
    out[index] = cell;
    cell.x = lerp(start?.x ?? 0, target.x, e);
    cell.y = lerp(start?.y ?? 0, target.y, e);
    cell.scale = lerp(start?.scale ?? 0, target.scale, e);
    cell.alpha = lerp(start?.alpha ?? 0, target.alpha, e);
    cell.colour = start ? mix(start.colour, target.colour, e) : [...target.colour];
  });
  return out;
};

export interface Landing extends GridPoint {
  colour: Rgb;
}

const CENTRE: Landing = { x: 0, y: 0, colour: WHITE };

const landingOf = (
  stage: FrameStage | undefined,
  settled: readonly CellTarget[],
  geometry: StageGeometry,
): Landing | undefined => {
  const lead = stage?.lead;
  if (lead === undefined) return undefined;
  if (typeof lead === 'function') return { ...lead(geometry), colour: WHITE };
  if (typeof lead !== 'number') return { x: lead.x, y: lead.y, colour: WHITE };
  const cell = settled[lead];
  return cell ? { x: cell.x, y: cell.y, colour: cell.colour } : CENTRE;
};

const inOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;

const inOutBack = (overshoot: number) => {
  const c = overshoot * 1.525;
  return (t: number) =>
    t < 0.5 ? ((2 * t) ** 2 * ((c + 1) * 2 * t - c)) / 2 : ((2 * t - 2) ** 2 * ((c + 1) * (t * 2 - 2) + c) + 2) / 2;
};

const EASES = [
  smoother,
  smoother,
  inOutSine,
  inOutBack(0.6),
  smoother,
  inOutSine,
  smoother,
  inOutBack(0.5),
  inOutSine,
  smoother,
];

const CURVES = [0, 0.14, -0.11, 0.2, -0.18, 0.12, -0.15, 0.1, -0.13, 0.17];

const easeOf = (frame: number) => EASES[frame % EASES.length] ?? smoother;

const control = (from: GridPoint, to: GridPoint, frame: number): GridPoint => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const bend = (CURVES[frame % CURVES.length] ?? 0) * 1.6;
  return { x: (from.x + to.x) / 2 - dy * bend, y: (from.y + to.y) / 2 + dx * bend };
};

const bezier = (from: GridPoint, via: GridPoint, to: GridPoint, t: number): GridPoint => {
  const s = 1 - t;
  return { x: s * s * from.x + 2 * s * t * via.x + t * t * to.x, y: s * s * from.y + 2 * s * t * via.y + t * t * to.y };
};

export const LEAD_SIZE = 1.2;

export const RING_SIZE = LEAD_SIZE * 1.7;

const TAIL = 4;

export interface LeadState extends GridPoint {
  colour: [number, number, number];
  alpha: number;
  size: number;
  ring: number;
  pulse?: { size: number; alpha: number };
  tail: (GridPoint & { size: number; alpha: number })[];
}

const resting = (at: Landing, alpha: number): LeadState => ({
  x: at.x,
  y: at.y,
  colour: mix(at.colour, WHITE, 0.35),
  alpha,
  size: LEAD_SIZE,
  ring: 0.6 * alpha,
  tail: [],
});

const leadAt = (
  from: Landing | undefined,
  to: Landing | undefined,
  hop: number,
  frame: number,
): LeadState | undefined => {
  const u = clamp(hop);
  if (!from && !to) return undefined;
  if (!from && to) return resting(to, smooth(u));
  if (from && !to) return resting(from, 1 - smooth(u));
  if (!from || !to) return undefined;
  const ease = easeOf(frame);
  const via = control(from, to, frame);
  const at = u <= 0 ? from : u >= 1 ? to : bezier(from, via, to, ease(u));
  const tail =
    u > 0 && u < 1
      ? Array.from({ length: TAIL }, (_, index) => index + 1)
          .filter((g) => u - g * 0.05 > 0)
          .map((g) => ({
            ...bezier(from, via, to, clamp(ease(u - g * 0.05))),
            size: LEAD_SIZE * (1 - g * 0.15),
            alpha: 0.24 * (1 - g / (TAIL + 1)),
          }))
      : [];
  const land = clamp((u - 0.86) / 0.14);
  return {
    x: at.x,
    y: at.y,
    colour: mix(mix(from.colour, to.colour, smooth(u)), WHITE, 0.35),
    alpha: 1,
    size: LEAD_SIZE * (1 + 0.3 * Math.max(0, Math.sin(clamp((u - 0.88) / 0.12) * Math.PI))),
    ring: 0.2 + 0.4 * smooth(u),
    pulse: land > 0 && land < 1 ? { size: LEAD_SIZE * (1.7 + 2.4 * land), alpha: (1 - land) * 0.7 } : undefined,
    tail,
  };
};

const DOT_SPACING = 12 / 1.3;

const dotsOf = (
  from: GridPoint,
  to: GridPoint,
  frame: number,
  upTo: number,
  unit: number,
  spacing: number,
): GridPoint[] => {
  const length = Math.hypot(to.x - from.x, to.y - from.y) * unit;
  if (length < 6 || upTo <= 0) return [];
  const count = Math.max(2, Math.floor(length / spacing));
  const via = control(from, to, frame);
  return Array.from({ length: count + 1 }, (_, index) => index / count)
    .filter((f) => f <= upTo)
    .map((f) => bezier(from, via, to, f));
};

export const threadOf = (
  landings: readonly (Landing | undefined)[],
  frame: number,
  hop: number,
  unit: number,
  spacing = DOT_SPACING,
): { dots: GridPoint[]; alpha: number; current: boolean }[] => {
  const thread: { dots: GridPoint[]; alpha: number; current: boolean }[] = [];
  for (let k = frame; k > 0; k--) {
    const from = landings[k - 1];
    const to = landings[k];
    if (!from || !to) continue;
    const current = k === frame;
    const dots = dotsOf(from, to, k, current ? clamp(easeOf(k)(clamp(hop))) : 1, unit, spacing);
    if (dots.length) thread.push({ dots, alpha: current ? 0.3 : 0.26 * 0.62 ** (frame - k), current });
  }
  return thread;
};

export const settledCells = (stage: FrameStage | undefined): CellTarget[] | undefined => {
  if (!stage) return undefined;
  const out: CellTarget[] = [];
  stage.place(1, out);
  return out;
};

export interface StageMotion {
  phases: ReturnType<typeof stagePhases>;
  x: number;
  landings: (Landing | undefined)[];
  lead: LeadState | undefined;
}

export const stageMotion = (
  stages: readonly (FrameStage | undefined)[],
  settled: readonly (readonly CellTarget[] | undefined)[],
  frame: number,
  progress: number,
  geometry: StageGeometry,
  still: boolean,
): StageMotion => {
  const phases = still || frame === 0 ? SETTLED : stagePhases(progress);
  const fromSide = stages[frame - 1]?.side ?? stages[frame]?.side ?? 'right';
  const x = stageCentreX(geometry, fromSide, stages[frame]?.side ?? fromSide, still ? 1 : progress);
  const landings = stages.map((stage, index) => landingOf(stage, settled[index] ?? [], geometry));
  return { phases, x, landings, lead: leadAt(landings[frame - 1], landings[frame], phases.hop, frame) };
};

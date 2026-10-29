import { besideEyebrow } from '~/web/index/frames/coverStage';
import { COOL, css, MUTED_INK, mix, ORANGE, PEACH, PINK, PURPLE, type Rgb, WHITE } from '~/web/index/palette';
import { breath, type GridPoint, lerp, type StageGeometry, smoother } from '~/web/index/stage';
import { leadLayer } from '~/web/index/stageLayers';
import { hash2 } from '~/web/index/stageLayouts';
import { LEAD_SIZE, RING_SIZE } from '~/web/index/stageTween';
import type { Layer } from '~/web/index/storyPainter';
import type { RunState } from '../running/queue';

export type Gathering =
  | { readonly kind: 'rest' }
  | { readonly kind: 'queued'; readonly position: number }
  | { readonly kind: 'sets'; readonly done: number; readonly of: number; readonly held: boolean }
  | { readonly kind: 'whole'; readonly of: number }
  | { readonly kind: 'stopped' };

export const REST: Gathering = { kind: 'rest' };

export const gatheringOf = (run: RunState | undefined, before: Gathering = REST): Gathering => {
  if (run === undefined) return REST;
  if (run.state === 'queued') return { kind: 'queued', position: run.position };
  if (run.state === 'running' || run.state === 'waiting') {
    return { kind: 'sets', done: run.sets, of: run.of, held: run.state === 'waiting' };
  }
  if (run.state === 'stored') return { kind: 'whole', of: 'of' in before ? before.of : 0 };
  return { kind: 'stopped' };
};

export const dims = ({ kind }: Gathering): boolean => kind === 'queued' || kind === 'sets' || kind === 'whole';

export const held = (gathering: Gathering): boolean => gathering.kind === 'sets' && gathering.held;

export const shareOf = (gathering: Gathering): number => {
  if (gathering.kind === 'whole') return 1;
  return gathering.kind === 'sets' && gathering.of > 0 ? Math.min(gathering.done, gathering.of) / gathering.of : 0;
};

const PHONE_MIDDLE = 215;
const SET_INKS: readonly Rgb[] = [PEACH, ORANGE, PINK, PURPLE, COOL];
const POINTS_PER_SET = { wide: 22, narrow: 14 };
const TRAVEL = 1.5;
const STAGGER = 0.7;
const ENTRANCE = 0.16;
const MOST_FRAMES = 6;

export const inkOf = (set: number, of: number): Rgb => {
  const along = (of > 1 ? set / (of - 1) : 0) * (SET_INKS.length - 1);
  const from = Math.min(SET_INKS.length - 2, Math.floor(along));
  return mix(SET_INKS[from] ?? WHITE, SET_INKS[from + 1] ?? WHITE, along - from);
};

const hashOf = (set: number, point: number, salt: number) => hash2(set * 97 + point, salt * 7919);

interface LightsClock {
  now: number;
  drift: number;
  still: boolean;
}

interface Light extends GridPoint {
  colour: Rgb;
  alpha: number;
}

export interface Lights {
  lead: GridPoint & { size: number };
  ahead: Light[];
  points: Light[];
}

export const storyLights = () => {
  const landedAt: number[] = [];
  let lead: GridPoint | undefined;
  let presence = 0;
  let last: number | undefined;

  return (geometry: StageGeometry, gathering: Gathering, { now, drift, still }: LightsClock): Lights => {
    const frames = last === undefined ? 1 : Math.min(Math.max((now - last) * 60, 0), MOST_FRAMES);
    last = now;
    const eased = (rate: number) => (still ? 1 : 1 - (1 - rate) ** frames);
    const twinkle = (phase: number, speed: number) => (still ? 0.5 : 0.5 + 0.5 * Math.sin(drift * speed + phase));
    const { width, mobile, unit, cell } = geometry;
    const centre = mobile ? { x: width / 2, y: PHONE_MIDDLE } : { x: geometry.right, y: geometry.middle };
    const ring = unit * (mobile ? 7 : 9.5);
    const spread = unit * (mobile ? 1.5 : 1.9);
    const of = 'of' in gathering ? gathering.of : 0;
    const done = gathering.kind === 'sets' ? Math.min(gathering.done, of) : of;
    const share = shareOf(gathering);

    const eyebrow = besideEyebrow(geometry);
    const rest = { x: geometry.right + eyebrow.x * unit, y: geometry.middle + eyebrow.y * unit };
    const position = gathering.kind === 'queued' ? gathering.position : 0;
    const head = Math.min(centre.x + ring, rest.x);
    const step = position > 1 ? Math.max(cell, Math.min(cell * 2.4, (rest.x - head) / (position - 1))) : 0;
    const ahead = Array.from({ length: Math.max(0, position - 1) }, (_, index) => ({
      x: head + index * step,
      y: centre.y,
      colour: MUTED_INK,
      alpha: 0.4 + 0.25 * twinkle(index * 1.7, 1.1),
    }));
    const target = position > 0 ? { x: head + (position - 1) * step, y: centre.y } : dims(gathering) ? centre : rest;
    const glide = eased(0.06);
    lead = lead ? { x: lerp(lead.x, target.x, glide), y: lerp(lead.y, target.y, glide) } : target;
    const core = lead;
    presence = lerp(presence, of > 0 ? 1 : 0, eased(0.05));

    const first = landedAt.length;
    for (let set = first; set < done; set++) landedAt[set] = still ? -Infinity : now + (set - first) * ENTRANCE;
    landedAt.length = Math.min(landedAt.length, done);

    const perSet = mobile ? POINTS_PER_SET.narrow : POINTS_PER_SET.wide;
    const points = Array.from({ length: of }, (_, set) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * set) / of;
      const anchor = { x: centre.x + Math.cos(angle) * ring, y: centre.y + Math.sin(angle) * ring };
      const ink = inkOf(set, of);
      const since = landedAt[set];
      return Array.from({ length: perSet }, (_, point): Light => {
        const r = spread * Math.sqrt(hashOf(set, point, 1));
        const phi = 2 * Math.PI * hashOf(set, point, 2);
        const away = { x: anchor.x + Math.cos(phi) * r, y: anchor.y + Math.sin(phi) * r };
        const waiting = (0.28 + 0.26 * twinkle(6.283 * hashOf(set, point, 7), 1.3)) * presence;
        if (since === undefined) return { ...away, colour: ink, alpha: waiting };
        const travelled = smoother((now - since - hashOf(set, point, 6) * STAGGER) / TRAVEL);
        const near = cell * RING_SIZE * 0.6 + unit * (0.4 + 2.2 * Math.sqrt(share)) * Math.sqrt(hashOf(set, point, 3));
        const orbit = 2 * Math.PI * hashOf(set, point, 4) + drift * 0.12 * (0.4 + hashOf(set, point, 5));
        const home = { x: core.x + Math.cos(orbit) * near, y: core.y + Math.sin(orbit) * near * 0.92 };
        const bend = Math.sin(Math.PI * travelled) * 0.18;
        return {
          x: lerp(away.x, home.x, travelled) - (home.y - away.y) * bend,
          y: lerp(away.y, home.y, travelled) + (home.x - away.x) * bend,
          colour: mix(ink, WHITE, 0.3 * travelled),
          alpha: lerp(waiting, 0.88 * presence, travelled),
        };
      });
    }).flat();

    return { lead: { ...core, size: LEAD_SIZE * (1 + 0.35 * share) * (still ? 1 : breath(drift)) }, ahead, points };
  };
};

export const lightsLayers = (geometry: StageGeometry, { lead, ahead, points }: Lights, still: boolean): Layer[] => {
  const pixel = geometry.mobile ? 4 : 5;
  const squares = (lights: readonly Light[], size: number) => (context: CanvasRenderingContext2D) => {
    for (const { x, y, colour, alpha } of lights) {
      if (alpha <= 0.01) continue;
      context.fillStyle = css(colour, Math.min(1, alpha));
      context.fillRect(Math.round(x / pixel) * pixel - size / 2, Math.round(y / pixel) * pixel - size / 2, size, size);
    }
  };
  const resting = {
    x: lead.x / geometry.unit,
    y: (lead.y - geometry.middle) / geometry.unit,
    colour: [...WHITE] as [number, number, number],
    alpha: 1,
    size: lead.size,
    ring: 0.6,
    tail: [],
  };
  return [
    { draw: squares(ahead, pixel * 2 - 1) },
    { draw: squares(points, pixel - 1) },
    leadLayer({ geometry, x: 0 }, resting, still),
  ];
};

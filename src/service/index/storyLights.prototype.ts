// PROTOTYPE, throwaway: the points of light a server run is drawn as, in the story treatment.
// Draws only what a run reports: its queue position, its sets done of `of`, whether it waits on GitLab.
import { besideEyebrow } from '~/web/index/frames/coverStage';
import { BG, COOL, css, HOT, MUTED_INK, mix, ORANGE, PEACH, PINK, PURPLE, type Rgb, WHITE } from '~/web/index/palette';
import { lerp, type StageGeometry, smoother } from '~/web/index/stage';
import { hash2 } from '~/web/index/stageLayouts';
import { LEAD_SIZE, RING_SIZE } from '~/web/index/stageTween';
import type { RunState } from '../running/queue';

export type Gathering =
  | { readonly kind: 'rest' }
  | { readonly kind: 'queued'; readonly position: number }
  | { readonly kind: 'sets'; readonly done: number; readonly of: number; readonly held: boolean }
  | { readonly kind: 'whole'; readonly of: number }
  | { readonly kind: 'stopped' };

/** px from the top: the surface leaves room above the headline for a gather on a phone. */
export const MOBILE_GATHER_MIDDLE = 215;

export const REST: Gathering = { kind: 'rest' };

export const gatheringOf = (run: RunState | undefined, every: number): Gathering => {
  if (run === undefined) return REST;
  if (run.state === 'queued') return { kind: 'queued', position: run.position };
  if (run.state === 'running') return { kind: 'sets', done: run.sets, of: run.of, held: false };
  if (run.state === 'waiting') return { kind: 'sets', done: run.sets, of: run.of, held: true };
  if (run.state === 'stored') return { kind: 'whole', of: every };
  return { kind: 'stopped' };
};

/** The ground dims for a run in flight or whole, and rests otherwise. */
export const dimsFor = ({ kind }: Gathering): boolean => kind === 'queued' || kind === 'sets' || kind === 'whole';

export const heldStill = (gathering: Gathering): boolean => gathering.kind === 'sets' && gathering.held;

const SET_INKS: readonly Rgb[] = [PEACH, ORANGE, PINK, PURPLE, COOL];
const POINTS_PER_SET = { wide: 22, narrow: 14 };
const TRAVEL = 1.5;
const STAGGER = 0.7;
const ENTRANCE_STEP = 0.16;

const inkOf = (set: number, of: number): Rgb => {
  const along = (of > 1 ? set / (of - 1) : 0) * (SET_INKS.length - 1);
  const from = Math.min(SET_INKS.length - 2, Math.floor(along));
  return mix(SET_INKS[from] ?? WHITE, SET_INKS[from + 1] ?? WHITE, along - from);
};

const hashOf = (set: number, point: number, salt: number) => hash2(set * 97 + point, salt * 7919);

const easeOver = (rate: number, frames: number) => 1 - (1 - rate) ** frames;

interface Point {
  x: number;
  y: number;
}

export interface LightsClock {
  /** Seconds, always running: tweens finish even while a run waits on GitLab. */
  now: number;
  /** Seconds, held while a run waits on GitLab: twinkle and orbit stop with the ground. */
  drift: number;
  still: boolean;
}

export const storyLights = () => {
  const gatheredAt: number[] = [];
  let presence = 0;
  let coreAlpha = 0;
  let core: Point | undefined;
  let last: number | undefined;

  return (context: CanvasRenderingContext2D, geometry: StageGeometry, gathering: Gathering, clock: LightsClock) => {
    const { width, height, mobile, unit, cell } = geometry;
    const { now, drift, still } = clock;
    const frames = last === undefined ? 1 : Math.min(Math.max((now - last) * 60, 0), 6);
    last = now;
    context.clearRect(0, 0, width, height);

    const pixel = mobile ? 4 : 5;
    // On a phone the copy fills the middle, so the gather takes the space the surface leaves above it.
    const centre = mobile ? { x: width * 0.5, y: MOBILE_GATHER_MIDDLE } : { x: geometry.right, y: geometry.middle };
    const ring = unit * (mobile ? 7 : 9.5);
    const spread = unit * (mobile ? 1.5 : 1.9);
    const gutter = Math.min(Math.max(width * 0.05, 20), 72);

    const inFlight = gathering.kind === 'queued' || gathering.kind === 'sets' || gathering.kind === 'whole';
    const sets = gathering.kind === 'sets' || gathering.kind === 'whole';
    const of = gathering.kind === 'sets' || gathering.kind === 'whole' ? gathering.of : 0;
    const done = gathering.kind === 'sets' ? Math.min(gathering.done, of) : gathering.kind === 'whole' ? of : 0;

    let queueHead = 0;
    let queueStep = 0;
    if (gathering.kind === 'queued') {
      queueHead = Math.min(centre.x + ring, width - gutter);
      const room = width - gutter - queueHead;
      queueStep =
        gathering.position > 1 ? Math.max(pixel * 2, Math.min(cell * 2.4, room / (gathering.position - 1))) : 0;
    }
    const eyebrow = besideEyebrow(geometry);
    const target =
      gathering.kind === 'queued'
        ? { x: queueHead + (gathering.position - 1) * queueStep, y: centre.y }
        : inFlight
          ? centre
          : { x: geometry.right + eyebrow.x * unit, y: geometry.middle + eyebrow.y * unit };

    const glide = still ? 1 : easeOver(0.06, frames);
    core = core ? { x: lerp(core.x, target.x, glide), y: lerp(core.y, target.y, glide) } : { ...target };
    presence = lerp(presence, sets ? 1 : 0, still ? 1 : easeOver(0.05, frames));
    coreAlpha = lerp(coreAlpha, 1, still ? 1 : easeOver(0.05, frames));

    const firstNew = gatheredAt.length;
    for (let set = 0; set < of; set++) {
      if (set < done) gatheredAt[set] ??= still ? -Infinity : now + (set - firstNew) * ENTRANCE_STEP;
    }
    gatheredAt.length = Math.min(gatheredAt.length, done);

    const square = (at: Point, colour: Rgb, alpha: number, size = pixel - 1) => {
      if (alpha <= 0.01) return;
      context.fillStyle = css(colour, Math.min(1, alpha));
      context.fillRect(Math.round(at.x / pixel) * pixel, Math.round(at.y / pixel) * pixel, size, size);
    };

    if (gathering.kind === 'queued') {
      for (let ahead = 1; ahead < gathering.position; ahead++) {
        const twinkle = still ? 0.5 : 0.5 + 0.5 * Math.sin(drift * 1.1 + ahead * 1.7);
        const at = { x: queueHead + (ahead - 1) * queueStep - pixel, y: centre.y - pixel };
        square(at, MUTED_INK, 0.4 + 0.25 * twinkle, pixel * 2 - 1);
      }
    }

    if (presence > 0.01 && of > 0) {
      const perSet = mobile ? POINTS_PER_SET.narrow : POINTS_PER_SET.wide;
      const share = done / of;
      for (let set = 0; set < of; set++) {
        const angle = -Math.PI / 2 + (2 * Math.PI * set) / of;
        const anchor = { x: centre.x + Math.cos(angle) * ring, y: centre.y + Math.sin(angle) * ring };
        const ink = inkOf(set, of);
        const since = gatheredAt[set];
        for (let point = 0; point < perSet; point++) {
          const r = spread * Math.sqrt(hashOf(set, point, 1));
          const phi = 2 * Math.PI * hashOf(set, point, 2);
          const away = { x: anchor.x + Math.cos(phi) * r, y: anchor.y + Math.sin(phi) * r };
          const twinkle = still ? 0.5 : 0.5 + 0.5 * Math.sin(drift * 1.3 + 6.283 * hashOf(set, point, 7));
          const waiting = (0.28 + 0.26 * twinkle) * presence;
          if (since === undefined) {
            square(away, ink, waiting);
            continue;
          }
          const travelled = smoother((now - since - hashOf(set, point, 6) * STAGGER) / TRAVEL);
          const near =
            cell * RING_SIZE * 0.6 + unit * (0.4 + 2.2 * Math.sqrt(share)) * Math.sqrt(hashOf(set, point, 3));
          const orbit = 2 * Math.PI * hashOf(set, point, 4) + drift * 0.12 * (0.4 + hashOf(set, point, 5));
          const home = { x: core.x + Math.cos(orbit) * near, y: core.y + Math.sin(orbit) * near * 0.92 };
          const bend = Math.sin(Math.PI * travelled) * 0.18;
          const at = {
            x: lerp(away.x, home.x, travelled) - (home.y - away.y) * bend,
            y: lerp(away.y, home.y, travelled) + (home.x - away.x) * bend,
          };
          square(at, mix(ink, WHITE, 0.3 * travelled), lerp(waiting, 0.88 * presence, travelled));
        }
      }
    }

    if (coreAlpha > 0.01) {
      const share = of > 0 ? done / of : 0;
      const breathe = still ? 1 : 1 + 0.12 * Math.sin(1.3 * drift);
      const size = LEAD_SIZE * cell * (1 + 0.35 * share) * breathe;
      context.fillStyle = css(mix(HOT, WHITE, 0.35), coreAlpha);
      context.fillRect(core.x - size / 2, core.y - size / 2, size, size);
      context.fillStyle = css(BG, coreAlpha);
      context.fillRect(core.x - size * 0.1, core.y - size * 0.1, size * 0.2, size * 0.2);
      const ring = RING_SIZE * cell * (1 + 0.35 * share);
      context.strokeStyle = css(WHITE, coreAlpha * 0.6);
      context.lineWidth = 1.2;
      context.strokeRect(core.x - ring / 2, core.y - ring / 2, ring, ring);
    }

    if (!inFlight && presence < 0.02) gatheredAt.length = 0;
  };
};

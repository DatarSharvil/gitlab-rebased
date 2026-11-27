import { rng } from '~/shared/seededRandom';
import type { Band } from './captionBand';
import { clamp, heatAt, lerp, TAU } from './kitPalette';
import {
  COLLECTIBLES,
  collectibleIndex,
  floorBelow,
  type LevelPlay,
  type LevelState,
  type Mote,
  runSlots,
  type Tip,
} from './level';
import { RUNNER_BOX, VISOR } from './runnerFrames';
import { collectedPitch, RUNNER_SOUNDS, type RunnerSound } from './runnerSound';
import type { View } from './view';

export interface Keys {
  left: boolean;
  right: boolean;
  jump: boolean;
}

export interface Runner {
  x: number;
  y: number;
  vx: number;
  vy: number;
  air: number;
  jumps: number;
  face: 1 | -1;
  walk: number;
  land: number;
  hidden: boolean;
  coy: number;
  buf: number;
  spin: number;
  onPad: number;
  glide: boolean;
}

export interface Teleport {
  t: number;
  dur: number;
  g: boolean;
  rev: boolean;
  final: boolean;
}

export interface Pickup {
  t: number;
  x: number;
  y: number;
  seed: number;
  name: string;
  i: number;
  slot: boolean;
}

export type GameEvent =
  | { kind: 'toast'; text: string; mark?: string }
  | { kind: 'announce'; text: string }
  | { kind: 'entered' }
  | { kind: 'beamed-out' }
  | { kind: 'sound'; sound: RunnerSound; pitch: number };

export interface Landmark {
  id: string;
  text: string;
  x: number;
  y: number;
  top: number;
  reach?: number;
  href?: string;
  key?: boolean;
  unlisted?: boolean;
}

export interface Pinned extends Landmark {
  visited: boolean;
  armed: boolean;
}

export const SW = RUNNER_BOX.w;
export const SH = RUNNER_BOX.h;

export const RUN_SPEED = 92;
export const JUMP_SPEED = 196;
export const DOUBLE_JUMP_SPEED = 178;
export const GRAVITY = 420;
export const GLIDE_GRAVITY = 120;
export const GLIDE_FALL = 34;
export const COYOTE = 0.1;
export const LAND_HOLD = 0.12;
export const STRIDE = 0.36;
export const SPRINT = 0.5;
const DUST_TTL = 0.36;
export const LAND_PUFF = 60;
export const JUMP_BUFFER = 0.12;
const PAD_HOLD = 0.45;
const BEAM_OUT = 1;
const FINAL_BEAM_OUT = 1.8;
const PAYOFF_READ = 3;
const WALL = 44;
const LANDMARK_REACH = 16;
const LANDMARK_RISE = 28;
const LANDMARK_AWAY = 48;

export interface Dust {
  x: number;
  y: number;
  vx: number;
  life: number;
  ttl: number;
  lit: boolean;
}

export interface Play {
  T: number;
  level: Level;
  runner: Runner;
  cam: number;
  camY: number;
  view: Pick<View, 'W' | 'H'>;
  got: boolean[];
  slots: readonly number[];
  moved: boolean;
  jumped: boolean;
  djumped: boolean;
  glided: boolean;
  dust: Dust[];
  sparks: Mote[];
  puffs: number;
  sped: number;
  tp: Teleport | null;
  pb: Pickup | null;
  glitch: number;
  still: boolean;
  final: boolean;
  paused: boolean;
  wiping: boolean;
  held: Keys;
  touchDir: number;
  beamedOut: boolean;
  payoffAt: number | null;
  random: () => number;
  events: GameEvent[];
  labels: Pinned[];
  band: Band | null;
}

export type Level = LevelPlay<Play>;

export type Declared<L extends Level = Level> = Omit<L, keyof LevelState>;

export const declared = <L extends Level>(level: Declared<L>) => level as L;

export interface PlayOptions {
  view?: Pick<View, 'W' | 'H'>;
  still?: boolean;
  seed?: number;
  final?: boolean;
  runKits?: readonly number[];
}

const freshRunner = (): Runner => ({
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  air: 0,
  jumps: 0,
  face: 1,
  walk: 0,
  land: 0,
  hidden: false,
  coy: 0,
  buf: 0,
  spin: 0,
  onPad: 0,
  glide: false,
});

export const collected = (play: Play) => play.got.filter(Boolean).length;

export const slotsFilled = (play: Play) => {
  const landing = play.pb && !play.pb.slot ? play.pb.i : undefined;
  return play.slots.map((i) => !!play.got[i] && i !== landing);
};

export const poppedSlot = (play: Play) => (play.pb?.slot ? play.slots.indexOf(play.pb.i) : undefined);

export const glitch = (play: Play, frames: number) => {
  if (!play.still) play.glitch = Math.max(play.glitch, frames);
};

export const toast = (play: Play, text: string) => play.events.push({ kind: 'toast', text });

export const pin = (play: Play, mark: Landmark) => {
  const pinned = { ...mark, visited: false, armed: false };
  const at = play.labels.findIndex(({ id }) => id === mark.id);
  if (at < 0) play.labels.push(pinned);
  else play.labels[at] = pinned;
};

export const landmark = (play: Play, mark: Landmark) => {
  pin(play, mark);
  play.events.push({ kind: 'toast', text: mark.text, mark: mark.id });
};

const revisit = (play: Play) => {
  const ch = play.runner;
  if (inTransition(play) || ch.hidden) return;
  for (const mark of play.labels) {
    const reach = mark.reach ?? LANDMARK_REACH;
    const dx = Math.abs(ch.x - mark.x);
    const dy = Math.abs(ch.y - mark.y);
    const near = dx < reach && dy < LANDMARK_RISE;
    if (near && mark.armed) landmark(play, mark);
    else if (near) mark.visited = true;
    else if (mark.visited && Math.hypot(Math.max(0, dx - reach), dy) > LANDMARK_AWAY) mark.armed = true;
  }
};

export const announce = (play: Play, text: string) => play.events.push({ kind: 'announce', text });

export const sound = (play: Play, asked: RunnerSound, pitch = 1) =>
  play.events.push({ kind: 'sound', sound: asked, pitch });

export const teleport = (play: Play, dur: number, rev = false, final = false) => {
  play.tp = { t: 0, dur, g: false, rev, final };
  if (!rev) sound(play, RUNNER_SOUNDS.beamIn);
  else sound(play, final && dur >= FINAL_BEAM_OUT ? RUNNER_SOUNDS.finalBeamOut : RUNNER_SOUNDS.beamOut);
};

const inTransition = (play: Play) => !!play.tp || play.wiping;

const payoffUp = (play: Play) => (play.payoffAt === null ? Number.POSITIVE_INFINITY : play.T - play.payoffAt);

export const padCharge = (play: Play) =>
  play.runner.onPad > 0 && !play.tp && payoffUp(play) < PAYOFF_READ ? payoffUp(play) / PAYOFF_READ : 0;

const beamOutSeconds = (play: Play, from: 'pad' | 'skip') => {
  if (play.still) return 0.05;
  if (from === 'pad' && play.final) return FINAL_BEAM_OUT;
  return BEAM_OUT;
};

const placeCollectible = (level: Level) => {
  const index = collectibleIndex(level.kitId);
  const collectible = level.geometry.collectible;
  const known = COLLECTIBLES[index];
  if (!known) level.geometry.collectible = null;
  else if (collectible) {
    collectible.i = index;
    collectible.seed = known.seed;
  }
};

const laidOut = (declared: Declared, H: number): Level => {
  const state: LevelState = {
    geometry: declared.layout(H),
    motes: [],
    done: false,
    fall: 0,
    fT: 0,
    splash: null,
    dimK: 0,
    built: null,
  };
  const level = Object.assign(declared, state);
  placeCollectible(level);
  return level;
};

const arrive = (play: Play) => {
  const { spawn, LW, LH } = play.level.geometry;
  play.runner = { ...freshRunner(), x: spawn.x, y: spawn.y, walk: play.runner.walk };
  play.pb = null;
  play.beamedOut = false;
  play.payoffAt = null;
  play.dust = [];
  play.sparks = [];
  play.puffs = 0;
  play.labels = [];
  play.cam = clamp(spawn.x - play.view.W * 0.42, 0, Math.max(0, LW - play.view.W));
  play.camY = clamp(spawn.y - play.view.H * 0.62, 0, Math.max(0, LH - play.view.H));
  glitch(play, 2);
  teleport(play, play.still ? 0.05 : 1.2);
  play.events.push({ kind: 'entered' });
};

export const enter = (play: Play, level: Declared) => {
  play.level = laidOut(level, play.view.H);
  arrive(play);
};

export const createPlay = (
  level: Declared,
  { view = { W: 480, H: 300 }, still = false, seed = 1, final = false, runKits }: PlayOptions = {},
) => {
  const play: Play = {
    T: 0,
    level: laidOut(level, view.H),
    runner: freshRunner(),
    cam: 0,
    camY: 0,
    view,
    got: COLLECTIBLES.map(() => false),
    slots: runSlots(runKits),
    moved: false,
    jumped: false,
    djumped: false,
    glided: false,
    dust: [],
    sparks: [],
    puffs: 0,
    sped: 0,
    tp: null,
    pb: null,
    glitch: 0,
    still,
    final,
    paused: false,
    wiping: false,
    held: { left: false, right: false, jump: false },
    touchDir: 0,
    beamedOut: false,
    payoffAt: null,
    random: rng(seed),
    events: [],
    labels: [],
    band: null,
  };
  arrive(play);
  return play;
};

export const pressJump = (play: Play) => {
  if (inTransition(play)) return;
  play.runner.buf = JUMP_BUFFER;
};

export const puff = (play: Play, x: number, vx: number) =>
  play.dust.push({ x, y: play.runner.y, vx, life: 0, ttl: DUST_TTL, lit: play.puffs++ % 8 < collected(play) });

const doJump = (play: Play) => {
  const ch = play.runner;
  if (!ch.air || ch.coy > 0) {
    ch.vy = -JUMP_SPEED;
    ch.air = 1;
    ch.jumps = 1;
    ch.coy = 0;
    play.jumped = true;
    sound(play, RUNNER_SOUNDS.jump);
  } else if (ch.jumps < 2) {
    ch.vy = -DOUBLE_JUMP_SPEED;
    ch.jumps = 2;
    ch.spin = 0.001;
    play.djumped = true;
    sound(play, RUNNER_SOUNDS.doubleJump);
  }
};

export const skip = (play: Play) => {
  if (inTransition(play) || play.beamedOut) return;
  announce(play, `Skipping ${play.level.name}`);
  teleport(play, beamOutSeconds(play, 'skip'), true, play.final);
};

export const restart = (play: Play) => {
  play.got.fill(false);
  play.moved = false;
  play.jumped = false;
  play.djumped = false;
  play.glided = false;
  play.tp = null;
  enter(play, play.level);
};

export const resizePlay = (play: Play, view: Pick<View, 'W' | 'H'>) => {
  const level = play.level;
  const was = level.geometry;
  const ch = play.runner;
  const on = ch.air
    ? -1
    : was.plats.findIndex((p) => Math.abs(p.y - ch.y) < 1 && ch.x >= p.x - 4 && ch.x <= p.x + p.w + 4);
  const from = was.plats[on];
  const seen = was.collectible?.seen ?? 0;
  play.view = view;
  level.geometry = level.layout(view.H);
  level.built = null;
  play.labels = [];
  placeCollectible(level);
  const next = level.geometry;
  if (next.collectible) {
    next.collectible.got = !!play.got[next.collectible.i];
    next.collectible.seen = seen;
  }
  const to = next.plats[on];
  if (from && to) {
    ch.x = to.x + clamp((ch.x - from.x) / Math.max(1, from.w)) * to.w;
    ch.y = to.y;
    ch.air = 0;
    ch.vy = 0;
  } else {
    ch.x = (ch.x / was.LW) * next.LW;
    ch.y = next.LH - (was.LH - ch.y);
    ch.air = 1;
  }
  play.cam = clamp(ch.x - view.W * 0.42, 0, Math.max(0, next.LW - view.W));
  play.camY = clamp(ch.y - view.H * 0.62, 0, Math.max(0, next.LH - view.H));
};

const stepMotes = (play: Play, dt: number) => {
  const level = play.level;
  const want = play.still ? level.moteN * 0.3 : level.moteN;
  const random = play.random;
  for (const e of level.geometry.emit) {
    e.acc = (e.acc ?? 0) + dt * e.rate * want;
    while (e.acc > 1) {
      e.acc--;
      if (level.motes.length < 260) {
        const q = random();
        level.motes.push({
          x: e.x + (q - 0.5) * e.r * 2,
          y: e.y + (random() - 0.5) * e.r,
          vy: -(2 + random() * 4),
          vx: (random() - 0.5) * 3,
          life: 0,
          ttl: 3 + random() * 4,
          p: random() * TAU,
          c: e.c,
        });
      }
    }
  }
  for (let i = level.motes.length - 1; i >= 0; i--) {
    const m = level.motes[i];
    if (!m) continue;
    m.life += dt;
    m.x += m.vx * dt + Math.sin(play.T * 1.3 + m.p) * 4 * dt;
    m.y += m.vy * dt;
    if (m.life > m.ttl) level.motes.splice(i, 1);
  }
};

const visorXY = (ch: Runner): [number, number] => [
  Math.round(ch.x) - Math.floor(SW / 2) + (ch.face > 0 ? VISOR.x : SW - 1 - VISOR.x),
  Math.round(ch.y) - SH + VISOR.y,
];

export const RANGE = [64, 84, 108, 136] as const;

export const visorStage = (play: Play) => Math.min(3, Math.floor(collected(play) / 2));

export const inCone = (play: Play, wx: number, wy: number) => {
  const ch = play.runner;
  const [vx, vy] = visorXY(ch);
  const stage = visorStage(play);
  const dx = (wx - vx) * ch.face;
  const dy = wy - vy;
  if (dx < -6 || dx > RANGE[stage]) return false;
  return Math.abs(dy) <= 7 + dx * (0.42 + stage * 0.08);
};

const stepCollectible = (play: Play, dt: number) => {
  const ch = play.runner;
  const collectible = play.level.geometry.collectible;
  if (collectible && !collectible.got) {
    collectible.seen = clamp(collectible.seen + (inCone(play, collectible.x, collectible.y) ? dt * 3 : -dt * 2));
    if (Math.abs(ch.x - collectible.x) < 10 && ch.y - SH < collectible.y + 8 && ch.y > collectible.y - 8) {
      collectible.got = true;
      play.got[collectible.i] = true;
      const name = COLLECTIBLES[collectible.i]?.name ?? '';
      play.pb = {
        t: 0,
        x: collectible.x,
        y: collectible.y,
        seed: collectible.seed,
        name,
        i: collectible.i,
        slot: false,
      };
      announce(play, `${name} collected. Visor range widened.`);
      sound(play, RUNNER_SOUNDS.collect, collectedPitch(collected(play)));
      glitch(play, 1);
    }
  }
  const pb = play.pb;
  if (pb) {
    pb.t += dt;
    if (pb.t > 0.5 && !pb.slot) {
      pb.slot = true;
      toast(play, `${pb.name} · ${collected(play)} of ${play.slots.length}`);
    }
    if (pb.t > 1.1) play.pb = null;
  }
};

/** Sparks trail a runner who holds collectibles, more for each one, while it moves or is airborne. */
export const emitSparks = (play: Play, dt: number) => {
  const ch = play.runner;
  const n = collected(play);
  const random = play.random;
  if (
    n > 0 &&
    !ch.hidden &&
    !play.tp &&
    (Math.abs(ch.vx) > 30 || ch.air) &&
    random() < dt * (1.5 + n * 1.8) &&
    play.sparks.length < 300
  )
    play.sparks.push({
      x: ch.x - ch.face * 6 + (random() - 0.5) * 4,
      y: ch.y - 4 - random() * 14,
      vx: -ch.face * 12,
      vy: -4 - random() * 6,
      life: 0,
      ttl: 0.45 + n * 0.07,
      p: random() * TAU,
      c: heatAt(random() * 32, play.T),
    });
};

/** Drift and rise each spark, dropping the ones that have burnt out. */
export const stepSparks = (play: Play, dt: number) => {
  for (const m of play.sparks) {
    m.life += dt;
    m.x += m.vx * dt + Math.sin(play.T * 1.3 + m.p) * 4 * dt;
    m.y += m.vy * dt;
  }
  play.sparks = play.sparks.filter((m) => m.life <= m.ttl);
};

/** Drift, rise and slow each puff of dust, dropping the ones that have faded. */
export const stepDust = (play: Play, dt: number) => {
  for (const d of play.dust) {
    d.life += dt;
    d.x += d.vx * dt;
    d.y -= 9 * dt;
    d.vx *= 1 - Math.min(1, dt * 5);
  }
  play.dust = play.dust.filter((d) => d.life < d.ttl);
};

export const stepPlay = (play: Play, dt: number) => {
  play.T += dt;
  const level = play.level;
  const { plats, pad, xmax, LW, LH, padOff } = level.geometry;
  const ch = play.runner;
  const tp = play.tp;
  if (tp) {
    tp.t += dt;
    if (tp.t >= tp.dur) {
      play.tp = null;
      if (tp.rev) {
        ch.hidden = true;
        play.beamedOut = true;
        play.events.push({ kind: 'beamed-out' });
      }
    }
  }
  const held = play.held;
  const dir =
    inTransition(play) || ch.hidden || play.paused ? 0 : (held.right ? 1 : 0) - (held.left ? 1 : 0) || play.touchDir;
  if (dir && !play.moved) play.moved = true;
  const skidding = Math.abs(ch.vx) > RUN_SPEED * 0.6;
  ch.vx = lerp(ch.vx, dir * RUN_SPEED, Math.min(1, dt * 12));
  const fast = Math.abs(ch.vx) > RUN_SPEED * 0.6;
  if (dir && dir !== ch.face && skidding && !ch.air) puff(play, ch.x + ch.face * 5, ch.face * 26);
  if (dir) ch.face = dir > 0 ? 1 : -1;
  play.sped = Math.abs(ch.vx) > RUN_SPEED * 0.9 ? play.sped + dt : 0;
  const px = ch.x;
  ch.x = clamp(ch.x + ch.vx * dt, WALL, xmax ?? pad.x + pad.w - 8);
  if (Math.abs(ch.vx) > 0.1 && !ch.air) {
    const stride = Math.floor(ch.walk / STRIDE);
    ch.walk += dt;
    if (fast && Math.floor(ch.walk / STRIDE) !== stride) {
      puff(play, ch.x - ch.face * 5, -ch.face * 14);
      sound(play, RUNNER_SOUNDS.step);
    }
  }
  for (const p of plats) {
    if (!p.solid) continue;
    if (ch.y > p.y + 1 && ch.x > p.x - 6 && ch.x < p.x + p.w + 6) {
      ch.x = px < p.x ? p.x - 6 : p.x + p.w + 6;
      ch.vx = 0;
    }
  }
  if (ch.buf > 0) {
    ch.buf -= dt;
    if (!inTransition(play) && !ch.hidden) {
      doJump(play);
      ch.buf = 0;
    }
  }
  if (ch.coy > 0) ch.coy -= dt;
  ch.glide = !!ch.air && held.jump && ch.vy > 0 && ch.jumps >= 2 && !inTransition(play);
  if (ch.glide) {
    ch.vy = Math.min(ch.vy, GLIDE_FALL);
    if (Math.abs(ch.vx) > 20) play.glided = true;
  }
  if (ch.air) {
    ch.vy += (ch.glide ? GLIDE_GRAVITY : GRAVITY) * dt;
    const ny = ch.y + ch.vy * dt;
    const floor = ch.vy >= 0 ? floorBelow(plats, ch.x, ch.y, ny) : null;
    if (floor !== null) {
      ch.y = floor;
      if (ch.vy > LAND_PUFF) {
        for (const side of [-1, 1]) puff(play, ch.x + side * 4, side * 22);
        sound(play, RUNNER_SOUNDS.land);
      }
      ch.vy = 0;
      ch.air = 0;
      ch.jumps = 0;
      ch.spin = 0;
      ch.land = LAND_HOLD;
    } else ch.y = ny;
  } else {
    const floor = floorBelow(plats, ch.x, ch.y - 2, ch.y + 2);
    if (floor === null) {
      ch.air = 1;
      ch.vy = 0;
      ch.coy = COYOTE;
      ch.jumps = 0;
    } else ch.y = floor;
  }
  if (ch.spin > 0) {
    ch.spin += dt;
    if (ch.spin > 0.5 || !ch.air) ch.spin = 0;
  }
  if (ch.land > 0) ch.land -= dt;
  stepDust(play, dt);
  emitSparks(play, dt);
  stepSparks(play, dt);
  const { W, H } = play.view;
  play.cam = lerp(play.cam, clamp(ch.x - W * 0.42, 0, Math.max(0, LW - W)), Math.min(1, dt * 4));
  play.camY = lerp(play.camY, clamp(ch.y - H * 0.62, 0, Math.max(0, LH - H)), Math.min(1, dt * 3.5));
  stepCollectible(play, dt);
  level.step(dt, play);
  if (level.done) play.payoffAt ??= play.T;
  revisit(play);
  stepMotes(play, dt);
  if (
    !inTransition(play) &&
    !ch.hidden &&
    !ch.air &&
    !padOff &&
    Math.abs(ch.y - pad.y) < 1 &&
    ch.x > pad.x - 2 &&
    ch.x < pad.x + pad.w + 2
  ) {
    ch.onPad += dt;
    if (ch.onPad > PAD_HOLD && payoffUp(play) >= PAYOFF_READ) {
      teleport(play, beamOutSeconds(play, 'pad'), true, play.final);
      ch.vx = 0;
    }
  } else ch.onPad = 0;
};

export const activeTip = (play: Play): Tip<Play> | undefined => {
  const tips = play.level.geometry.tips as Tip<Play>[] | undefined;
  const ch = play.runner;
  if (!tips || play.tp || ch.hidden) return undefined;
  let best: Tip<Play> | undefined;
  let distance = Number.POSITIVE_INFINITY;
  for (const tip of tips) {
    const d = Math.abs(tip.x - 30 - ch.x);
    if (!tip.done(play) && ch.x > tip.x - 150 && ch.x < tip.x + 90 && d < distance && (tip.ready?.(play) ?? true)) {
      distance = d;
      best = tip;
    }
  }
  return best;
};

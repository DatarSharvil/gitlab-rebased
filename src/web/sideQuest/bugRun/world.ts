import { rng } from '~/shared/seededRandom';
import {
  COYOTE,
  DOUBLE_JUMP_SPEED,
  GLIDE_FALL,
  GLIDE_GRAVITY,
  GRAVITY,
  JUMP_BUFFER,
  JUMP_SPEED,
  LAND_HOLD,
  RUN_SPEED,
} from '../../index/game/engine';
import { lerp } from '../../index/game/kitPalette';

export const W = 400;
export const H = 240;

export interface Ledge {
  x: number;
  y: number;
  w: number;
  ground: boolean;
}

const ledge = (x: number, y: number, w: number): Ledge => ({ x, y, w, ground: false });

export const GROUND: Ledge = { x: 0, y: 220, w: W, ground: true };

export const LEDGES: readonly Ledge[] = [
  GROUND,
  ledge(28, 176, 104),
  ledge(268, 176, 104),
  ledge(138, 132, 124),
  ledge(20, 88, 100),
  ledge(280, 88, 100),
  ledge(150, 48, 100),
];

export const TUNING = {
  dotPoints: 10,
  dotMax: 5,
  dotFirstAfter: 0.8,
  dotEveryMin: 1.4,
  dotEveryMax: 2.6,
  dotLife: 9,
  dotOnGroundChance: 0.25,
  crawlerPoints: 20,
  crawlerSpeedMin: 30,
  crawlerSpeedMax: 44,
  crawlerHopMin: 150,
  crawlerHopMax: 190,
  crawlerHopEveryMin: 2.2,
  crawlerHopEveryMax: 4.5,
  crawlerTurnAtEdge: 0.35,
  shooterPoints: 30,
  shooterSpeedMin: 18,
  shooterSpeedMax: 24,
  shooterHopMin: 130,
  shooterHopMax: 150,
  shooterHopEveryMin: 5,
  shooterHopEveryMax: 8,
  shooterTurnAtEdge: 0.6,
  shooterFirstShotMin: 1.6,
  shooterFirstShotMax: 2.6,
  shooterShotEveryMin: 1.8,
  shooterShotEveryMax: 3,
  shooterCharge: 0.55,
  shooterAimReach: 30,
  beamSpeed: 150,
  shooterEvery: 3,
  bugWarning: 0.7,
  bugFirstAfter: 0.8,
  bugsAtStart: 2,
  bugCap: 10,
  pointsPerExtraBug: 40,
  secondsPerExtraBug: 12,
  paceMax: 0.5,
  paceFullAfter: 240,
  stompBounce: 150,
};

export type Tuning = { [K in keyof typeof TUNING]: number };

export type BugKind = 'crawler' | 'shooter';

export interface Held {
  left: boolean;
  right: boolean;
  jump: boolean;
}

export interface Runner {
  x: number;
  y: number;
  vx: number;
  vy: number;
  air: boolean;
  jumps: number;
  face: 1 | -1;
  walk: number;
  land: number;
  coy: number;
  buf: number;
  glide: boolean;
  through: Ledge | null;
  chain: number;
}

export interface Bug {
  kind: BugKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  air: boolean;
  face: 1 | -1;
  speed: number;
  walk: number;
  hopIn: number;
  shotIn: number;
  charge: number;
  leaving: boolean;
  squashed: boolean;
}

export interface Warning {
  kind: BugKind;
  x: number;
  t: number;
}

export interface Beam {
  x: number;
  y: number;
  vx: number;
}

export interface Dot {
  x: number;
  y: number;
  life: number;
  age: number;
}

export type Ending = BugKind | 'beam';

export type WorldEvent =
  | { kind: 'dot'; x: number; y: number; points: number }
  | { kind: 'squash'; bug: Bug; points: number }
  | { kind: 'double-jump'; x: number; y: number }
  | { kind: 'ended'; by: Ending };

export type Log = [step: number, bits: number][];

export interface World {
  seed: number;
  tuning: Tuning;
  random: () => number;
  T: number;
  elapsed: number;
  score: number;
  dotsTaken: number;
  runner: Runner;
  bugs: Bug[];
  warnings: Warning[];
  beams: Beam[];
  dots: Dot[];
  dotIn: number;
  spawned: number;
  ended: Ending | null;
  events: WorldEvent[];
  steps: number;
  pressed: number;
  log: Log;
}

export interface Box {
  l: number;
  r: number;
  t: number;
  b: number;
}

export const runnerBox = (r: Pick<Runner, 'x' | 'y'>): Box => ({ l: r.x - 5, r: r.x + 5, t: r.y - 24, b: r.y - 1 });
export const bugBox = (b: Pick<Bug, 'x' | 'y'>): Box => ({ l: b.x - 6, r: b.x + 6, t: b.y - 7, b: b.y });
export const beamBox = (m: Beam): Box => ({ l: m.x - 3, r: m.x + 3, t: m.y - 1, b: m.y + 1 });
export const dotReach = { x: 9, y: 15 } as const;

const overlap = (a: Box, b: Box) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
const shifted = (box: Box, dx: number): Box => ({ ...box, l: box.l + dx, r: box.r + dx });
const touches = (runner: Box, other: Box) => [0, -W, W].some((dx) => overlap(shifted(runner, dx), other));
const wrap = (x: number) => ((x % W) + W) % W;
const between = (random: () => number, low: number, high: number) => low + random() * (high - low);

const newRunner = (): Runner => ({
  x: W / 2,
  y: GROUND.y,
  vx: 0,
  vy: 0,
  air: false,
  jumps: 0,
  face: 1,
  walk: 0,
  land: 0,
  coy: 0,
  buf: 0,
  glide: false,
  through: null,
  chain: 0,
});

export const createWorld = (seed: number, tuning: Tuning = TUNING): World => ({
  seed,
  tuning,
  random: rng(seed),
  T: 0,
  elapsed: 0,
  score: 0,
  dotsTaken: 0,
  runner: newRunner(),
  bugs: [],
  warnings: [],
  beams: [],
  dots: [],
  dotIn: tuning.dotFirstAfter,
  spawned: 0,
  ended: null,
  events: [],
  steps: 0,
  pressed: 0,
  log: [],
});

const supportUnder = (x: number, y: number, ignore: Ledge | null = null) =>
  LEDGES.find((p) => p !== ignore && x >= p.x - 4 && x <= p.x + p.w + 4 && Math.abs(y - p.y) < 0.5);

const landing = (x: number, from: number, to: number, half: number, ignore: Ledge | null) => {
  let best: Ledge | undefined;
  for (const p of LEDGES) {
    if (p === ignore || x + half < p.x || x - half > p.x + p.w) continue;
    if (from <= p.y + 0.01 && to >= p.y && (!best || p.y < best.y)) best = p;
  }
  return best;
};

const LEFT = 1;
const RIGHT = 2;
const JUMP = 4;
const PRESSED_JUMP = 8;
const PRESSED_DROP = 16;

export const pressJump = (world: World) => {
  world.pressed |= PRESSED_JUMP;
  world.runner.buf = JUMP_BUFFER;
};

export const pressDrop = (world: World) => {
  world.pressed |= PRESSED_DROP;
  const ch = world.runner;
  if (ch.air || world.ended) return;
  const under = supportUnder(ch.x, ch.y);
  if (!under || under.ground) return;
  ch.through = under;
  ch.air = true;
  ch.jumps = 1;
  ch.vy = 20;
  ch.y += 1;
};

const stepRunner = (world: World, dt: number, held: Held) => {
  const ch = world.runner;
  const dir = (held.right ? 1 : 0) - (held.left ? 1 : 0);
  ch.vx = lerp(ch.vx, dir * RUN_SPEED, Math.min(1, dt * 12));
  if (dir) ch.face = dir > 0 ? 1 : -1;
  ch.x = wrap(ch.x + ch.vx * dt);
  if (Math.abs(ch.vx) > 0.1 && !ch.air) ch.walk += dt;
  if (ch.buf > 0) {
    if (!ch.air || ch.coy > 0) {
      ch.vy = -JUMP_SPEED;
      ch.air = true;
      ch.jumps = 1;
      ch.coy = 0;
      ch.buf = 0;
      ch.through = null;
    } else if (ch.jumps < 2) {
      ch.vy = -DOUBLE_JUMP_SPEED;
      ch.jumps = 2;
      ch.buf = 0;
      world.events.push({ kind: 'double-jump', x: ch.x, y: ch.y });
    } else ch.buf -= dt;
  }
  if (ch.coy > 0) ch.coy -= dt;
  if (ch.through && ch.y > ch.through.y + 8) ch.through = null;
  ch.glide = ch.air && held.jump && ch.vy > 0 && ch.jumps >= 2;
  if (ch.glide) ch.vy = Math.min(ch.vy, GLIDE_FALL);
  if (ch.air) {
    ch.vy += (ch.glide ? GLIDE_GRAVITY : GRAVITY) * dt;
    const to = ch.y + ch.vy * dt;
    const floor = ch.vy >= 0 ? landing(ch.x, ch.y, to, 4, ch.through) : undefined;
    if (floor) {
      ch.y = floor.y;
      ch.vy = 0;
      ch.air = false;
      ch.jumps = 0;
      ch.glide = false;
      ch.chain = 0;
      ch.land = LAND_HOLD;
    } else ch.y = to;
  } else if (!supportUnder(ch.x, ch.y)) {
    ch.air = true;
    ch.vy = 0;
    ch.coy = COYOTE;
    ch.jumps = 0;
  }
  if (ch.land > 0) ch.land -= dt;
};

interface Spec {
  speed: Pair;
  hop: Pair;
  hopEvery: Pair;
  turnAtEdge: number;
  points: number;
}

type Pair = readonly [low: number, high: number];

const spec = (t: Tuning, kind: BugKind): Spec =>
  kind === 'crawler'
    ? {
        speed: [t.crawlerSpeedMin, t.crawlerSpeedMax],
        hop: [t.crawlerHopMin, t.crawlerHopMax],
        hopEvery: [t.crawlerHopEveryMin, t.crawlerHopEveryMax],
        turnAtEdge: t.crawlerTurnAtEdge,
        points: t.crawlerPoints,
      }
    : {
        speed: [t.shooterSpeedMin, t.shooterSpeedMax],
        hop: [t.shooterHopMin, t.shooterHopMax],
        hopEvery: [t.shooterHopEveryMin, t.shooterHopEveryMax],
        turnAtEdge: t.shooterTurnAtEdge,
        points: t.shooterPoints,
      };

const pick = (world: World, [low, high]: Pair) => between(world.random, low, high);

export const bugTarget = (world: World) => {
  const t = world.tuning;
  const extra =
    Math.floor(world.score / Math.max(1, t.pointsPerExtraBug)) +
    Math.floor(world.elapsed / Math.max(0.001, t.secondsPerExtraBug));
  return Math.min(t.bugCap, t.bugsAtStart + extra);
};

const warn = (world: World) => {
  const every = Math.max(1, Math.round(world.tuning.shooterEvery));
  const kind: BugKind = world.spawned % every === every - 1 ? 'shooter' : 'crawler';
  const [low, high] = world.runner.x < W / 2 ? [W * 0.55, W - 30] : [30, W * 0.45];
  world.warnings.push({ kind, x: Math.round(between(world.random, low, high)), t: world.tuning.bugWarning });
  world.spawned++;
};

const drop = (world: World, { kind, x }: Warning) => {
  const t = world.tuning;
  const s = spec(t, kind);
  const pace = 1 + Math.min(t.paceMax, world.elapsed / Math.max(1, t.paceFullAfter));
  world.bugs.push({
    kind,
    x,
    y: -10,
    vx: 0,
    vy: 40,
    air: true,
    face: world.random() < 0.5 ? -1 : 1,
    speed: pick(world, s.speed) * pace,
    walk: 0,
    hopIn: pick(world, s.hopEvery),
    shotIn: between(world.random, t.shooterFirstShotMin, t.shooterFirstShotMax),
    charge: 0,
    leaving: false,
    squashed: false,
  });
};

const stepBug = (world: World, b: Bug, dt: number) => {
  const t = world.tuning;
  const s = spec(t, b.kind);
  b.walk += dt;
  const charging = b.charge > 0;
  b.vx = charging ? 0 : b.face * b.speed;
  if (!b.air) {
    b.hopIn -= dt;
    const under = supportUnder(b.x, b.y);
    const next = b.x + b.vx * dt;
    if (under && !under.ground && !b.leaving && (next < under.x || next > under.x + under.w)) {
      if (world.random() < s.turnAtEdge) {
        b.face = b.face > 0 ? -1 : 1;
        b.vx = b.face * b.speed;
      } else b.leaving = true;
    }
    if (b.hopIn <= 0 && !charging) {
      b.vy = -pick(world, s.hop);
      b.air = true;
      b.hopIn = pick(world, s.hopEvery);
    }
  }
  if (b.kind === 'shooter' && !b.air && !world.ended) {
    if (charging) {
      b.charge -= dt;
      if (b.charge <= 0) {
        world.beams.push({ x: b.x + b.face * 8, y: b.y - 3, vx: b.face * t.beamSpeed });
        b.shotIn = between(world.random, t.shooterShotEveryMin, t.shooterShotEveryMax);
      }
    } else {
      b.shotIn -= dt;
      if (b.shotIn <= 0) {
        b.charge = t.shooterCharge;
        if (Math.abs(world.runner.y - b.y) < t.shooterAimReach) b.face = world.runner.x > b.x ? 1 : -1;
      }
    }
  }
  if (b.air) b.vy += GRAVITY * dt;
  b.x += b.vx * dt;
  if (b.x < 8) {
    b.x = 8;
    b.face = 1;
  } else if (b.x > W - 8) {
    b.x = W - 8;
    b.face = -1;
  }
  if (b.air) {
    const to = b.y + b.vy * dt;
    const floor = b.vy >= 0 ? landing(b.x, b.y, to, 3, null) : undefined;
    if (floor) {
      b.y = floor.y;
      b.vy = 0;
      b.air = false;
      b.leaving = false;
    } else b.y = to;
  } else if (!supportUnder(b.x, b.y)) {
    b.air = true;
    b.vy = 0;
    b.leaving = false;
  }
};

const spawnDot = (world: World) => {
  const t = world.tuning;
  const ledges = LEDGES.filter((p) => !p.ground);
  const pool = world.random() < t.dotOnGroundChance ? [GROUND] : ledges;
  const ch = world.runner;
  for (let tries = 0; tries < 8; tries++) {
    const p = pool[Math.floor(world.random() * pool.length)] ?? GROUND;
    const x = Math.round(between(world.random, p.x + 10, p.x + p.w - 10));
    const y = p.y - 14;
    const dx = x - ch.x;
    const dy = y - (ch.y - 14);
    if (dx * dx + dy * dy < 40 * 40) continue;
    if (world.dots.some((d) => Math.abs(d.x - x) < 20 && Math.abs(d.y - y) < 10)) continue;
    world.dots.push({ x, y, life: t.dotLife, age: 0 });
    return;
  }
};

const squash = (world: World, b: Bug, held: Held) => {
  const ch = world.runner;
  b.squashed = true;
  ch.chain++;
  const points = spec(world.tuning, b.kind).points * ch.chain;
  world.score += points;
  world.events.push({ kind: 'squash', bug: b, points });
  ch.vy = held.jump ? -JUMP_SPEED : -world.tuning.stompBounce;
  ch.air = true;
  ch.jumps = 1;
  ch.glide = false;
};

const end = (world: World, by: Ending) => {
  world.ended = by;
  world.events.push({ kind: 'ended', by });
};

const collide = (world: World, held: Held) => {
  const ch = world.runner;
  const box = runnerBox(ch);
  for (const b of world.bugs) {
    if (b.squashed || !touches(box, bugBox(b))) continue;
    if (ch.vy > 0 && ch.y - (b.y - 7) <= 7) {
      squash(world, b, held);
      continue;
    }
    return end(world, b.kind);
  }
  world.bugs = world.bugs.filter((b) => !b.squashed);
  if (world.beams.some((m) => touches(box, beamBox(m)))) end(world, 'beam');
};

const collect = (world: World) => {
  const ch = world.runner;
  world.dots = world.dots.filter((d) => {
    const near = [0, -W, W].some((dx) => Math.abs(d.x - (ch.x + dx)) < dotReach.x);
    if (!near || Math.abs(d.y - (ch.y - 14)) >= dotReach.y) return true;
    world.score += world.tuning.dotPoints;
    world.dotsTaken++;
    world.events.push({ kind: 'dot', x: d.x, y: d.y, points: world.tuning.dotPoints });
    return false;
  });
};

const record = (world: World, held: Held) => {
  const bits = (held.left ? LEFT : 0) | (held.right ? RIGHT : 0) | (held.jump ? JUMP : 0) | world.pressed;
  const last = world.log.at(-1);
  if (last ? last[1] !== bits : bits !== 0) world.log.push([world.steps, bits]);
  world.pressed = 0;
  world.steps++;
};

export const stepWorld = (world: World, dt: number, held: Held) => {
  world.T += dt;
  for (const d of world.dots) d.age += dt;
  if (world.ended) {
    for (const b of world.bugs) stepBug(world, b, dt);
    return;
  }
  record(world, held);
  const t = world.tuning;
  world.elapsed += dt;
  stepRunner(world, dt, held);
  if (world.elapsed > t.bugFirstAfter && world.bugs.length + world.warnings.length < bugTarget(world)) warn(world);
  for (const w of world.warnings) {
    w.t -= dt;
    if (w.t <= 0) drop(world, w);
  }
  world.warnings = world.warnings.filter((w) => w.t > 0);
  for (const b of world.bugs) stepBug(world, b, dt);
  for (const m of world.beams) m.x += m.vx * dt;
  world.beams = world.beams.filter((m) => m.x > -10 && m.x < W + 10);
  world.dotIn -= dt;
  if (world.dotIn <= 0) {
    if (world.dots.length < t.dotMax) spawnDot(world);
    world.dotIn = between(world.random, t.dotEveryMin, t.dotEveryMax);
  }
  for (const d of world.dots) d.life -= dt;
  world.dots = world.dots.filter((d) => d.life > 0);
  collect(world);
  collide(world, held);
};

const STEPS_A_SECOND = 120;

export const STEP = 1 / STEPS_A_SECOND;

export const MOST_STEPS = 3600 * STEPS_A_SECOND;

export const BUILD_TAG = 'wltlrubci2APx5p6';

export const advance = (world: World, seconds: number, held: Held) => {
  for (let i = Math.round(seconds / STEP); i > 0; i--) stepWorld(world, STEP, held);
};

const BITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef';

const PACKED = /^(?:(?:0|[1-9]\d*)[A-Za-f](?:[1-9]\d*[A-Za-f])*)?$/;

const CHANGE = /(\d+)([A-Za-f])/g;

export const packLog = (log: Log): string =>
  log.map(([step, bits], at) => `${step - (log[at - 1]?.[0] ?? 0)}${BITS[bits]}`).join('');

export const unpackLog = (packed: string): Log | undefined => {
  if (!PACKED.test(packed)) return undefined;
  const log: Log = [];
  let step = 0;
  for (const [, since, bits] of packed.matchAll(CHANGE)) {
    step += Number(since);
    log.push([step, BITS.indexOf(bits)]);
  }
  return log;
};

export interface Replayed {
  score: number;
  ended: Ending | null;
  steps: number;
}

export const replay = (seed: number, log: Log, tuning: Tuning = TUNING): Replayed => {
  const world = createWorld(seed, tuning);
  const held: Held = { left: false, right: false, jump: false };
  let bits = 0;
  let next = 0;
  while (!world.ended && world.steps < MOST_STEPS) {
    for (let entry = log[next]; entry && entry[0] <= world.steps; entry = log[++next]) bits = entry[1];
    held.left = (bits & LEFT) !== 0;
    held.right = (bits & RIGHT) !== 0;
    held.jump = (bits & JUMP) !== 0;
    if (bits & PRESSED_JUMP) pressJump(world);
    if (bits & PRESSED_DROP) pressDrop(world);
    stepWorld(world, STEP, held);
    world.events.length = 0;
  }
  return { score: world.score, ended: world.ended, steps: world.steps };
};

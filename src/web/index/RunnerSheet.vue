<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import './game/gameTokens.css';
import {
  createPlay,
  emitSparks,
  GLIDE_FALL,
  GRAVITY,
  JUMP_SPEED,
  LAND_HOLD,
  LAND_PUFF,
  type Play,
  puff,
  RUN_SPEED,
  SH,
  STRIDE,
  SW,
  stepDust,
  stepSparks,
} from './game/engine';
import { frameLoop } from './game/frameLoop';
import { GROUND, rgba, Vb } from './game/kitPalette';
import type { Frame } from './game/level';
import { boot } from './game/levels/boot';
import { cellsOf, drawChar, type Pose, SC, visorLight } from './game/runner';
import { RUNNER_FRAMES } from './game/runnerFrames';
import { screenRatio, viewOf } from './game/view';

export type RunnerMotion = 'sheet' | 'idle' | 'run' | 'jump' | 'glide' | 'double-jump' | 'beam-in' | 'beam-out';

const {
  motion = 'sheet',
  scale = 0,
  face = 1,
  collected = 0,
  flare = 0,
  light = true,
  still = false,
  grid = false,
} = defineProps<{
  motion?: RunnerMotion;
  scale?: number;
  face?: 1 | -1;
  collected?: number;
  flare?: number;
  light?: boolean;
  still?: boolean;
  grid?: boolean;
}>();

type Set = keyof typeof RUNNER_FRAMES;

const SETS = Object.keys(RUNNER_FRAMES) as Set[];
const SHEET_PANEL = SW + 8;
const MOTION_PANEL = 96;
const FLOOR = 6;
const HEAD = 4;
const OVER = -Math.min(0, ...SETS.flatMap((set) => RUNNER_FRAMES[set].map((frame) => frame.top)));
const LIFT = 12;
const STRIP_ROW = SH + OVER + 2;
const JUMP_ROOM = Math.ceil(JUMP_SPEED ** 2 / (2 * GRAVITY)) + 4;
const BEAM_IN = 1.3;
const BEAM_OUT = 1;
const BEAM_REST = 0.8;
const JUMP_REST = 0.7;
const STRIP_PER_ROW = 8;
const STRIP_CELL = SW + 2;

interface Fit {
  device: number;
  css: number;
  label: string;
}

const fitFor = (): Fit => {
  const dpr = screenRatio();
  if (scale > 0) return { device: scale, css: scale, label: `${scale}× zoom` };
  const { S } = viewOf(window.innerWidth, window.innerHeight, dpr);
  return {
    device: Math.max(1, Math.round(S * dpr)),
    css: S,
    label: `${S}× as the game draws it in a ${window.innerWidth}×${window.innerHeight} window`,
  };
};

const fit = ref<Fit>({ device: 1, css: 1, label: '' });
const refit = () => {
  fit.value = fitFor();
};

const stage = useTemplateRef<HTMLCanvasElement>('stage');
const strip = useTemplateRef<HTMLCanvasElement>('strip');

const level = boot({ id: 'boot', name: 'Boot' });
if (level.geometry.collectible) level.geometry.collectible.got = true;
const play: Play = createPlay(level);
let T = 0;
let walk = 0;
let hop = { y: 0, vy: 0, air: 0, land: 0, rest: JUMP_REST };
let beam = 0;

const room = () => (motion === 'jump' ? JUMP_ROOM : motion === 'glide' || motion === 'double-jump' ? LIFT : 0);
const panelH = () => HEAD + OVER + room() + SH + FLOOR;
const stageW = () => (motion === 'sheet' ? SHEET_PANEL * SETS.length : MOTION_PANEL);
const stripFit = (): Fit =>
  scale > 0
    ? { ...fit.value, device: Math.max(2, Math.floor(scale / 2)), css: Math.max(2, Math.floor(scale / 2)) }
    : fit.value;
const stripRows = () => Math.ceil(SETS.reduce((n, set) => n + RUNNER_FRAMES[set].length, 0) / STRIP_PER_ROW);

const poseOf = (set: Set) => {
  const ch = play.runner;
  Object.assign(ch, { air: 0, vx: 0, vy: 0, land: 0, glide: false, spin: 0, walk });
  play.sped = 0;
  if (set === 'run' || set === 'land') ch.vx = RUN_SPEED;
  if (set === 'land') ch.land = LAND_HOLD;
  if (set === 'rise' || set === 'top' || set === 'fall' || set === 'spin' || set === 'glide') ch.air = 1;
  if (set === 'spin') Object.assign(ch, { vy: -JUMP_SPEED, spin: (play.T % 0.5) + 0.001 });
  if (set === 'glide') Object.assign(ch, { vy: GLIDE_FALL, glide: true });
  if (set === 'rise') ch.vy = -JUMP_SPEED;
  if (set === 'fall') ch.vy = JUMP_SPEED;
};

/** Puff dust where the game would, with the runner standing on this panel's floor. */
const dustAt = (x: number, vx: number) => {
  const ch = play.runner;
  Object.assign(ch, { x: MOTION_PANEL / 2, y: panelH() - FLOOR, face });
  puff(play, ch.x + x * face, vx * face);
};

const step = (dt: number) => {
  if (still) return;
  T += dt;
  const stride = Math.floor(walk / STRIDE);
  walk += dt;
  beam += dt;
  if (motion === 'run' && Math.floor(walk / STRIDE) !== stride) dustAt(-5, -14);
  stepDust(play, dt);
  emitSparks(play, dt);
  stepSparks(play, dt);
  // The floor scrolls under the run story, so its dust and sparks drift back with it.
  if (motion === 'run') for (const d of [...play.dust, ...play.sparks]) d.x -= RUN_SPEED * dt;
  if (hop.air) {
    hop.vy += GRAVITY * dt;
    hop.y += hop.vy * dt;
    if (hop.y >= 0) {
      if (motion === 'jump' && hop.vy > LAND_PUFF) for (const side of [-1, 1]) dustAt(side * 4, side * 22);
      hop = { y: 0, vy: 0, air: 0, land: LAND_HOLD, rest: JUMP_REST };
    }
  } else if (hop.land > 0) hop.land -= dt;
  else {
    hop.rest -= dt;
    if (hop.rest <= 0) hop = { y: 0, vy: -JUMP_SPEED, air: 1, land: 0, rest: JUMP_REST };
  }
};

const motionPose = () => {
  const ch = play.runner;
  play.tp = null;
  switch (motion) {
    case 'idle':
      poseOf('idle');
      return 0;
    case 'run':
      poseOf('run');
      play.sped = 1;
      return 0;
    case 'jump':
      poseOf('idle');
      Object.assign(ch, { air: hop.air, vy: hop.vy, land: hop.land });
      return hop.y;
    case 'glide':
      poseOf('glide');
      return Math.round(Math.sin(T * 2) * 2) - (LIFT - 2);
    case 'double-jump': {
      poseOf('rise');
      const at = T % 0.8;
      ch.spin = at < 0.5 ? at + 0.001 : 0;
      return -LIFT;
    }
    case 'beam-in':
    case 'beam-out': {
      poseOf('idle');
      const dur = motion === 'beam-in' ? BEAM_IN : BEAM_OUT;
      if (beam > dur + BEAM_REST) beam = 0;
      if (beam < dur) play.tp = { t: beam, dur, g: false, rev: motion === 'beam-out', final: false };
      else if (motion === 'beam-out') ch.hidden = true;
      return 0;
    }
    default:
      return 0;
  }
};

const ground = (g: CanvasRenderingContext2D, x: number, y: number, w: number, scroll: number) => {
  g.fillStyle = GROUND.t;
  g.fillRect(x, y, w, 1);
  g.fillStyle = GROUND.f;
  g.fillRect(x, y + 1, w, FLOOR - 1);
  g.fillStyle = GROUND.edge;
  for (let tx = x - (scroll % 12); tx < x + w; tx += 12) if (tx >= x && tx + 2 <= x + w) g.fillRect(tx, y + 3, 2, 1);
};

const drawPanel = (g: CanvasRenderingContext2D, x: number, y: number, w: number, lift: number) => {
  const h = panelH();
  const floorY = y + h - FLOOR;
  g.fillStyle = Vb[1];
  g.fillRect(x, y, w, h);
  ground(g, x, floorY, w, motion === 'run' ? Math.floor(T * RUN_SPEED) : 0);
  const ch = play.runner;
  ch.x = x + w / 2;
  ch.y = floorY + lift;
  ch.face = face;
  play.T = T;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  drawChar(g, play, h);
  if (light && !ch.hidden) {
    const frame: Frame<Play> = { X: g, W: w, H: h, T, canvasOf, sprites, cx: 0, cy: 0, play };
    g.globalCompositeOperation = 'lighter';
    visorLight(frame);
    g.globalCompositeOperation = 'source-over';
  }
  g.restore();
};

const sprites = new Map<string, HTMLCanvasElement | CanvasPattern>();
const canvasOf = (width: number, height: number) =>
  Object.assign(document.createElement('canvas'), { width: Math.max(1, width | 0), height: Math.max(1, height | 0) });

let buffer: HTMLCanvasElement | undefined;

const blit = (to: HTMLCanvasElement, from: HTMLCanvasElement, { device: by, css }: Fit) => {
  const out = to.getContext('2d');
  if (!out) return;
  if (to.width !== from.width * by || to.height !== from.height * by) {
    to.width = from.width * by;
    to.height = from.height * by;
  }
  to.style.width = `${from.width * css}px`;
  to.style.height = `${from.height * css}px`;
  out.imageSmoothingEnabled = false;
  out.clearRect(0, 0, to.width, to.height);
  out.drawImage(from, 0, 0, to.width, to.height);
  if (!grid || by < 4) return;
  out.fillStyle = rgba(Vb[11], 0.12);
  for (let x = by; x < to.width; x += by) out.fillRect(x, 0, 1, to.height);
  for (let y = by; y < to.height; y += by) out.fillRect(0, y, to.width, 1);
};

const paint = () => {
  const canvas = stage.value;
  if (!canvas) return;
  const W = stageW();
  const H = panelH();
  if (!buffer || buffer.width !== W || buffer.height !== H) buffer = canvasOf(W, H);
  const g = buffer.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, W, H);
  play.got = Array.from({ length: 8 }, (_, i) => i < collected);
  level.flare = flare;
  play.runner.hidden = false;
  if (motion === 'sheet')
    SETS.forEach((set, i) => {
      poseOf(set);
      play.tp = null;
      drawPanel(g, i * SHEET_PANEL, 0, SHEET_PANEL, 0);
    });
  else drawPanel(g, 0, 0, MOTION_PANEL, motionPose());
  blit(canvas, buffer, fit.value);
};

const paintStrip = () => {
  const canvas = strip.value;
  if (!canvas) return;
  const poses: Pose[] = SETS.flatMap((set) => RUNNER_FRAMES[set].map((_, i) => ({ set, i })));
  const sheet = canvasOf(STRIP_CELL * STRIP_PER_ROW, STRIP_ROW * stripRows());
  const g = sheet.getContext('2d');
  if (!g) return;
  g.fillStyle = Vb[1];
  g.fillRect(0, 0, sheet.width, sheet.height);
  poses.forEach((p, n) => {
    const ox = (n % STRIP_PER_ROW) * STRIP_CELL + 1;
    const oy = Math.floor(n / STRIP_PER_ROW) * STRIP_ROW + OVER + 1;
    for (const cell of cellsOf(p)) {
      g.fillStyle = SC[cell.k] ?? '#000000';
      g.fillRect(ox + (face > 0 ? cell.x : SW - 1 - cell.x), oy + cell.y, 1, 1);
    }
  });
  blit(canvas, sheet, stripFit());
};

const loop = frameLoop((dt) => {
  step(dt);
  paint();
});

const onResize = () => {
  refit();
  paintStrip();
  paint();
};

onMounted(() => {
  refit();
  paintStrip();
  paint();
  loop.start();
  window.addEventListener('resize', onResize);
});
onUnmounted(() => {
  loop.stop();
  window.removeEventListener('resize', onResize);
});
watch(
  () => [motion, scale, face, collected, flare, light, grid],
  () => {
    play.dust = [];
    play.sparks = [];
    refit();
    paintStrip();
    paint();
  },
  { flush: 'post' },
);
</script>

<template>
  <div class="runner-sheet game-tokens gl-dark-scope">
    <canvas ref="stage" role="img" :aria-label="`The runner, ${motion}`" />
    <ol v-if="motion === 'sheet'" class="labels" :style="{ '--w': `${SHEET_PANEL * fit.css}px` }">
      <li v-for="set in SETS" :key="set">{{ set }}</li>
    </ol>
    <canvas v-if="motion === 'sheet'" ref="strip" role="img" aria-label="Every runner frame" />
    <p class="fit">{{ fit.label }}</p>
  </div>
</template>

<style scoped>
.runner-sheet {
  display: inline-flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  background: var(--ink);
  color: var(--fg2);
  font-family: var(--f-mono);
  font-size: 12px;
}
canvas {
  display: block;
  image-rendering: pixelated;
}
.labels {
  display: flex;
  margin: 0;
  padding: 0;
  list-style: none;
}
.labels li {
  width: var(--w);
  text-align: center;
}
.fit {
  margin: 0;
  color: var(--fg3);
}
</style>

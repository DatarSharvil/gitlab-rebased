<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { useReducedMotion } from '../components/composables/useReducedMotion';
import EndScreen from './EndScreen.vue';
import './game/gameTokens.css';
import type { Level } from './game/engine';
import { type BeamedOut, drawFinale, type Finale, finaleOf } from './game/finale';
import { frameLoop } from './game/frameLoop';
import { cellsOf, type Point } from './game/gateField';
import { controlFor } from './game/input';
import { type CanvasOf, contextOf } from './game/kitDither';
import { clamp } from './game/kitPalette';
import { type RunLevel, runLevels } from './game/levelPlans';
import { padded } from './game/levelText';
import { drawOpening, type OpeningField } from './game/opening';
import type { KeyScript } from './game/playLevel';
import { beamedOut, createRun, type Run, type RunEvent, restartRun, startRun, stepRun, wipeSeconds } from './game/run';
import { cssSize, fitView as fitted, type View } from './game/view';
import { drawWipe, type WipeField, type WipeSurface, wipeAtmosphere, wipeField, wipeSurface } from './game/wipe';
import { useInvitation } from './invitation';
import LevelCard from './LevelCard.vue';
import StoryGame from './StoryGame.vue';
import type { StoryFigures } from './storyFigures';
import type { StoryContext } from './storyLevels';
import { storyLevels } from './storyLevels';

export type RunOpening = 'boot' | 'card';

const {
  figures,
  context,
  opens = 'boot',
} = defineProps<{
  figures: StoryFigures;
  context: StoryContext;
  opens?: RunOpening;
}>();

interface Playing {
  story: RunLevel['story'];
  level: Level;
  route: KeyScript;
  final: boolean;
}

const CARD_AT = 0.45;
const SETTLE = 10;

let levels: RunLevel[] = [];

const root = useTemplateRef<HTMLElement>('root');
const canvas = useTemplateRef<HTMLCanvasElement>('canvas');

const phase = ref<Run['phase']>('opening');
const chrome = ref(false);
const card = ref({ shown: false, light: false, number: '', name: '', objective: '' });
const atmosphere = ref(1);
const playing = shallowRef<Playing | null>(null);
const canvasSize = ref({ width: '0px', height: '0px' });
const got = ref(0);
const total = ref(0);

const reduced = useReducedMotion();
const invitation = useInvitation();
let run: Run | undefined;

let view: View = { W: 480, H: 300, S: 1 };
let field: OpeningField | undefined;
let wipeAt: WipeSurface | undefined;
let wiping: WipeField | undefined;
let scratch: HTMLCanvasElement | undefined;
let resizing: ResizeObserver | undefined;
let first: Playing | undefined;
let pending: Playing | undefined;
let finale: Finale | undefined;
let point: Point = { x: 240, y: 150 };

const canvasOf: CanvasOf = (width, height) =>
  Object.assign(document.createElement('canvas'), { width: Math.max(1, width | 0), height: Math.max(1, height | 0) });

const gated = computed(() => (!chrome.value && phase.value !== 'ended') || phase.value === 'finale');

const playingOf = (runLevel: RunLevel): Playing => {
  const { story, plan } = runLevel;
  return { story, level: plan.build(story, context), route: plan.route(), final: runLevel === levels.at(-1) };
};

const firstLevel = () => {
  const [opening] = levels;
  if (!opening) return undefined;
  const level = playingOf(opening);
  level.level.layout(view.H);
  const { spawn, LW, LH } = level.level.geometry;
  const cx = clamp(spawn.x - view.W * 0.42, 0, Math.max(0, LW - view.W));
  const cy = clamp(spawn.y - view.H * 0.62, 0, Math.max(0, LH - view.H));
  point = { x: spawn.x - cx, y: spawn.y - cy - 6 };
  return level;
};

const handle = (events: RunEvent[]) => {
  for (const event of events) {
    if (event.kind === 'entered') {
      const opening = event.index === 0 ? first : pending;
      const each = levels[event.index];
      playing.value = opening ?? (each ? playingOf(each) : null);
      first = undefined;
      pending = undefined;
    } else if (event.kind === 'ended') playing.value = null;
  }
};

const sync = () => {
  if (!run) return;
  phase.value = run.phase;
  chrome.value = run.chrome;
  const fade = run.wipe ? wipeAtmosphere(run.wipe.t) : 1;
  if (atmosphere.value !== fade) atmosphere.value = fade;
  const shown = run.wipe?.card ?? false;
  if (card.value.shown !== shown) card.value = { ...card.value, shown };
};

const draw = () => {
  const target = canvas.value;
  if (!target || !run) return;
  const X = contextOf(target);
  if (run.phase === 'opening') {
    field ??= { W: view.W, H: view.H, cells: cellsOf(view.W, view.H) };
    scratch ??= canvasOf(view.W, view.H);
    drawOpening(X, scratch, field, run.warp, point);
  } else if (run.phase === 'finale' && finale) {
    drawFinale(X, finale, run.finale, view.W, view.H);
  } else if (run.wipe && wiping) {
    wipeAt ??= wipeSurface(canvasOf, view.W, view.H);
    drawWipe(X, wipeAt, wiping, run.wipe);
  } else X.clearRect(0, 0, view.W, view.H);
};

const advance = (dt: number) => {
  if (!run) return;
  handle(stepRun(run, dt));
  draw();
  sync();
};

const loop = frameLoop(advance);

const fitView = () => {
  const element = root.value;
  const target = canvas.value;
  if (!element || !target) return;
  view = fitted(element);
  target.width = view.W;
  target.height = view.H;
  canvasSize.value = cssSize(view);
  field = undefined;
  wipeAt = undefined;
  scratch = undefined;
};

const start = () => {
  if (!run) return;
  first = firstLevel();
  handle(startRun(run));
  sync();
};

const CARD = { wide: 860, gap: 56, width: 420, widest: 1120, top: 48, aspect: 1240 / 900 } as const;

const cardPoint = (): Point => {
  const element = root.value;
  if (!element) return { x: view.W / 2, y: view.H / 2 };
  const [w, h] = [element.clientWidth, element.clientHeight];
  const ex = Math.min(w * 0.94, CARD.widest);
  const css =
    w > CARD.wide
      ? { x: (w - ex) / 2 + ex - CARD.width / 2, y: h * 0.05 + CARD.top + (CARD.width * CARD.aspect) / 2 }
      : { x: w / 2, y: h / 2 };
  return {
    x: (css.x - (w - view.W * view.S) / 2) / view.S,
    y: (css.y - (h - view.H * view.S) / 2) / view.S,
  };
};

const toNext = (beamed?: BeamedOut) => {
  if (!run) return;
  if (beamed) got.value = beamed.got;
  const next = levels[run.index + 1];
  if (!next) {
    const at = beamed?.at ?? { x: view.W / 2, y: view.H / 2 };
    finale = finaleOf(canvasOf, beamed?.frame ?? null, view.W, view.H, at, cardPoint());
    handle(beamedOut(run));
    sync();
    return;
  }
  pending = next ? playingOf(next) : undefined;
  const story = pending?.story;
  wiping = wipeField(canvasOf, view.W, view.H, pending?.level.kitId ?? null, story?.name ?? '');
  card.value = {
    shown: false,
    light: wiping.light,
    number: story ? `${padded(story.hud.number)} / ${story.hud.total}` : '',
    name: story?.name ?? '',
    objective: story?.objective ?? '',
  };
  handle(beamedOut(run));
  sync();
};

const again = () => {
  if (!run) return;
  handle(restartRun(run));
  sync();
};

const opened = (run: Run) => {
  start();
  handle(stepRun(run, SETTLE));
  toNext();
  handle(stepRun(run, CARD_AT * wipeSeconds(run)));
};

const refit = () => {
  fitView();
  draw();
};

const keyDown = (event: KeyboardEvent) => {
  if (run?.phase === 'ended' && controlFor(event) === 'restart') {
    event.preventDefault();
    if (!event.repeat) again();
  }
};

onMounted(() => {
  levels = runLevels(storyLevels(figures, context));
  total.value = levels.length;
  const started = createRun({ levels: levels.length, still: reduced.value });
  run = started;
  fitView();
  window.addEventListener('keydown', keyDown);
  resizing = new ResizeObserver(refit);
  if (root.value) resizing.observe(root.value);
  if (opens === 'card') {
    opened(started);
    draw();
    sync();
    return;
  }
  start();
  loop.start();
});

watch(reduced, (still) => {
  if (run) run.still = still;
});

onUnmounted(() => {
  loop.stop();
  window.removeEventListener('keydown', keyDown);
  resizing?.disconnect();
});
</script>

<template>
  <div ref="root" :class="['story-run', 'game-tokens', { gated, spread: card.shown, wiping: phase === 'wiping' }]">
    <StoryGame
      v-if="playing"
      :story="playing.story"
      :level="playing.level"
      moment="playable"
      :route="playing.route"
      :final="playing.final"
      :wiping="phase === 'wiping'"
      :atmosphere="atmosphere"
      :on-beamed-out="toNext"
      :on-restarted="again"
      :invitation="invitation"
      :whose-year="`@${context.reader.username}'s ${context.gitlabYear}`"
    />
    <canvas ref="canvas" class="overlay" aria-hidden="true" :style="canvasSize" />
    <LevelCard v-bind="card" />
    <EndScreen
      v-if="phase === 'ended'"
      :figures="figures"
      :username="context.reader.username"
      :year="context.gitlabYear"
      :got="got"
      :levels="total"
      :invitation="invitation"
      @replay="again"
    />
  </div>
</template>

<style scoped>
.story-run {
  position: relative;
  width: 100%;
  height: 100svh;
  overflow: hidden;
  background: #0f0e13;
  color: var(--fg);
  font-family: var(--f-mono);
  -webkit-font-smoothing: antialiased;
}
.story-run > :deep(.story-game) {
  position: absolute;
  inset: 0;
}
.overlay {
  position: absolute;
  left: 50%;
  top: 50%;
  z-index: 1;
  transform: translate(-50%, -50%);
  image-rendering: pixelated;
  display: block;
  pointer-events: none;
}
.gated :deep(.hud),
.gated :deep(.caption),
.gated :deep(.pad),
.gated :deep(.tips),
.gated :deep(.invite-pill),
.gated :deep(.rotate) {
  visibility: hidden;
}
.spread :deep(.hud > :not(.top-left)) {
  visibility: hidden;
}
.wiping :deep(.tips),
.wiping :deep(.caption),
.wiping :deep(.invite-pill) {
  visibility: hidden;
  animation: none;
}
</style>

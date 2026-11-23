<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { useReducedMotion } from '../components/composables/useReducedMotion';
import { pageHref } from '../components/sitePages';
import { type DeepLink, deepLinkOf, FROM_LOADER } from './deepLink';
import EndScreen from './EndScreen.vue';
import './game/gameTokens.css';
import type { Level } from './game/engine';
import { type BeamedOut, drawFinale, type Finale, finaleOf } from './game/finale';
import { frameLoop } from './game/frameLoop';
import { cellsOf, type Point } from './game/gateField';
import { drawGate, gateLogin } from './game/gate';
import { controlFor } from './game/input';
import { type CanvasOf, contextOf } from './game/kitDither';
import { clamp } from './game/kitPalette';
import { type RunLevel, runLevels } from './game/levelPlans';
import { padded } from './game/levelText';
import { drawFlyIn, drawOpening, type OpeningField } from './game/opening';
import type { KeyScript } from './game/playLevel';
import {
  backToStart,
  beamedOut,
  createRun,
  pickLevel,
  playFromStart,
  type Run,
  type RunEvent,
  restartRun,
  openMenu,
  resumeFromMenu,
  CLOSE,
  FLY_IN,
  skipToCard,
  startRun,
  stepRun,
  wipeSeconds,
} from './game/run';
import { cssSize, fitView as fitted, sameView, type View } from './game/view';
import { drawWipe, type WipeField, type WipeSurface, wipeAtmosphere, wipeField, wipeSurface } from './game/wipe';
import { useInvitation } from './invitation';
import LevelCard from './LevelCard.vue';
import StartScreen from './StartScreen.prototype.vue';
import { finishedKeyOf, markFinished } from './startMenu.prototype';
import StoryGame from './StoryGame.vue';
import type { StoryFigures } from './storyFigures';
import type { StoryContext, StoryLevel } from './storyLevels';
import { storyLevels } from './storyLevels';

export type RunOpening = 'boot' | 'level-card';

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
const stories = shallowRef<StoryLevel[]>([]);
const skipped = ref(false);
const picking = ref(false);

const reduced = useReducedMotion();
const invitation = useInvitation();
let run: Run | undefined;

let view: View = { W: 480, H: 300, S: 1 };
let field: OpeningField | undefined;
let base: HTMLCanvasElement | undefined;
let wipeAt: WipeSurface | undefined;
let wiping: WipeField | undefined;
let scratch: HTMLCanvasElement | undefined;
let resizing: ResizeObserver | undefined;
let first: Playing | undefined;
let pending: Playing | undefined;
let finale: Finale | undefined;
let linkedTo: DeepLink | undefined;
let point: Point = { x: 240, y: 150 };

const canvasOf: CanvasOf = (width, height) =>
  Object.assign(document.createElement('canvas'), { width: Math.max(1, width | 0), height: Math.max(1, height | 0) });

const gated = computed(
  () =>
    (!chrome.value && phase.value !== 'ended') ||
    phase.value === 'finale' ||
    phase.value === 'start' ||
    phase.value === 'closing' ||
    phase.value === 'returning',
);
const resuming = ref(false);
const startScreenOn = opens === 'boot';
const inLevel = computed(() => ['playing', 'wiping', 'finale'].includes(phase.value));
const whoseYear = computed(() => `@${context.reader.username}'s ${context.gitlabYear}`);

const playingOf = (runLevel: RunLevel): Playing => {
  const { story, plan } = runLevel;
  return { story, level: plan.build(story, context), route: plan.route(), final: runLevel === levels.at(-1) };
};

const firstLevel = () => arrivalAt(0);

const arrivalAt = (index: number) => {
  const opening = levels[index];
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
      picking.value = false;
    } else if (event.kind === 'ended') playing.value = null;
  }
};

const sync = () => {
  if (!run) return;
  phase.value = run.phase;
  chrome.value = run.chrome;
  resuming.value = run.resuming;
  const fade = run.wipe ? wipeAtmosphere(run.wipe.t) : 1;
  if (atmosphere.value !== fade) atmosphere.value = fade;
  const shown = run.wipe?.card ?? false;
  if (card.value.shown !== shown) card.value = { ...card.value, shown };
};

// PROTOTYPE: the frame the start screen's field shows now, for Start to fly into Boot.
const gateFrame = () => {
  const frame = canvasOf(view.W, view.H);
  drawGate(contextOf(frame), gateLogin(canvasOf, view.W, view.H), {
    T: performance.now() / 1000,
    still: reduced.value,
  });
  return frame;
};

const draw = () => {
  const target = canvas.value;
  if (!target || !run) return;
  const X = contextOf(target);
  if (run.phase === 'flying') {
    field ??= { W: view.W, H: view.H, cells: cellsOf(view.W, view.H) };
    base ??= gateFrame();
    drawFlyIn(X, base, field, run.warp, point);
  } else if (run.phase === 'opening') {
    field ??= { W: view.W, H: view.H, cells: cellsOf(view.W, view.H) };
    scratch ??= canvasOf(view.W, view.H);
    drawOpening(X, scratch, field, run.warp, point);
  } else if (run.phase === 'returning') {
    field ??= { W: view.W, H: view.H, cells: cellsOf(view.W, view.H) };
    base ??= gateFrame();
    drawFlyIn(X, base, field, FLY_IN - run.warp, point);
  } else if (run.phase === 'closing') {
    field ??= { W: view.W, H: view.H, cells: cellsOf(view.W, view.H) };
    scratch ??= canvasOf(view.W, view.H);
    drawOpening(X, scratch, field, OPENED * (1 - run.warp / CLOSE), point);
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
  followLink();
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
  base = undefined;
  wipeAt = undefined;
  scratch = undefined;
};

const start = () => {
  if (!run) return;
  first = firstLevel();
  handle(startRun(run));
  followLink();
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

const wipeTo = (index: number) => {
  const next = levels[index];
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
};

const toNext = (beamed?: BeamedOut) => {
  if (!run) return;
  if (beamed) got.value = beamed.got;
  if (levels[run.index + 1]) wipeTo(run.index + 1);
  else {
    const at = beamed?.at ?? { x: view.W / 2, y: view.H / 2 };
    finale = finaleOf(canvasOf, beamed?.frame ?? null, view.W, view.H, at, cardPoint());
  }
  handle(beamedOut(run));
  sync();
};

const again = () => {
  if (!run) return;
  skipped.value = false;
  handle(restartRun(run));
  sync();
};

const OPENED = 1.25;

const pauseToMenu = (at: Point) => {
  if (!run) return;
  point = at;
  handle(openMenu(run));
  sync();
};

const resume = () => {
  if (!run) return;
  base = undefined;
  handle(resumeFromMenu(run));
  sync();
};

const toMenu = () => {
  if (!run) return;
  skipped.value = false;
  picking.value = false;
  if (!run.still) {
    point = cardPoint();
    base = gateFrame();
  }
  handle(backToStart(run));
  sync();
};

const finishedKey = computed(() => finishedKeyOf(context.reader.username, context.gitlabYear));

watch(phase, (now) => {
  if (now === 'ended' && !skipped.value) markFinished(finishedKey.value);
});

const playOn = () => {
  if (!run) return;
  first = firstLevel();
  base = undefined;
  handle(playFromStart(run));
  sync();
};

const pick = (index: number) => {
  if (!run) return;
  const wiped = index > 0 && run.still;
  if (wiped) wipeTo(index);
  else if (index > 0) {
    pending = arrivalAt(index);
    base = undefined;
  } else {
    first = firstLevel();
    base = undefined;
  }
  picking.value = wiped;
  handle(pickLevel(run, index));
  sync();
};

const toCard = () => {
  if (!run) return;
  skipped.value = true;
  if (run.phase === 'start' && !run.still) {
    const middle = { x: view.W / 2, y: view.H / 2 };
    finale = finaleOf(canvasOf, gateFrame(), view.W, view.H, middle, cardPoint());
  }
  handle(skipToCard(run));
  sync();
};

const followLink = () => {
  if (!run || linkedTo === undefined || (linkedTo !== 'card' && run.phase !== 'start')) return;
  const to = linkedTo;
  linkedTo = undefined;
  if (to === 'card') toCard();
  else pick(to);
};

const opened = (run: Run) => {
  start();
  handle(stepRun(run, SETTLE));
  toNext();
  handle(stepRun(run, CARD_AT * wipeSeconds(run)));
};

const refit = () => {
  if (root.value && sameView(fitted(root.value), view)) return;
  fitView();
  draw();
};

const keyDown = (event: KeyboardEvent) => {
  if (run?.phase === 'ended' && controlFor(event) === 'restart') {
    event.preventDefault();
    if (!event.repeat) toMenu();
  }
};

onMounted(() => {
  levels = runLevels(storyLevels(figures, context));
  total.value = levels.length;
  stories.value = levels.map(({ story }) => story);
  const startScreen = opens === 'boot';
  if (startScreen)
    linkedTo = deepLinkOf(
      window.location.hash,
      stories.value.map(({ id }) => id),
    );
  const fromLoader = startScreen && window.location.hash === FROM_LOADER;
  const started = createRun({ levels: levels.length, still: reduced.value, startScreen, menuFirst: !fromLoader });
  run = started;
  fitView();
  window.addEventListener('keydown', keyDown);
  resizing = new ResizeObserver(refit);
  if (root.value) resizing.observe(root.value);
  if (opens === 'level-card') {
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
  <div
    ref="root"
    :class="[
      'story-run',
      'game-tokens',
      { gated, 'in-level': inLevel, opening: phase === 'opening', spread: card.shown, wiping: phase === 'wiping' },
    ]"
  >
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
      :on-menu="startScreenOn ? pauseToMenu : undefined"
      :invitation="invitation"
      :whose-year="whoseYear"
      :paused="
        phase === 'start' || phase === 'closing' || picking || (resuming && (phase === 'flying' || phase === 'opening'))
      "
    />
    <canvas ref="canvas" class="overlay" aria-hidden="true" :style="canvasSize" />
    <LevelCard v-bind="card" />
    <StartScreen
      v-if="phase === 'start'"
      :levels="stories"
      :dashboard-href="pageHref(context.base ?? '', 'dashboard')"
      :whose-year="whoseYear"
      :invitation="invitation"
      :finished-key="finishedKey"
      :year="context.gitlabYear"
      :username="context.reader.username"
      @play="playOn"
      @card="toCard"
      @level="pick"
      :paused="resuming"
      @resume="resume"
    />
    <EndScreen
      v-if="phase === 'ended'"
      :figures="figures"
      :username="context.reader.username"
      :year="context.gitlabYear"
      :got="got"
      :levels="total"
      :played="!skipped"
      :dashboard-href="pageHref(context.base ?? '', 'dashboard')"
      :invitation="invitation"
      @replay="toMenu"
    />
  </div>
</template>

<style scoped>
.story-run {
  position: relative;
  width: 100%;
  height: 100dvh;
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
.gated > .story-game :deep(.hud),
.gated > .story-game :deep(.caption),
.gated > .story-game :deep(.pad),
.gated > .story-game :deep(.tips),
.gated > .story-game :deep(.invite-pill),
.gated > .story-game :deep(.rotate),
.opening > .story-game :deep(.rotate) {
  visibility: hidden;
}
.spread :deep(.hud > :not(.top-left)) {
  visibility: hidden;
}
.wiping > .story-game :deep(.tips),
.wiping > .story-game :deep(.caption),
.wiping > .story-game :deep(.invite-pill) {
  visibility: hidden;
  animation: none;
}
</style>

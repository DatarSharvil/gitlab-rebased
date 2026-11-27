<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { useReducedMotion } from '../components/composables/useReducedMotion';
import { measure } from '../components/measure';
import { pageHref } from '../components/sitePages';
import type { YearAt } from '../components/yearMenu';
import { useBoard } from '../sideQuest/bugRun/board';
import { type DeepLink, deepLinkAcross, fromLoader } from './deepLink';
import EndScreen from './EndScreen.vue';
import './game/gameTokens.css';
import { CARD_SOUNDS } from './game/cardSound';
import type { Declared } from './game/engine';
import { type BeamedOut, drawFinale, type Finale, finaleOf } from './game/finale';
import { frameLoop } from './game/frameLoop';
import { drawGate, gateLogin } from './game/gate';
import { cellsOf, type Point } from './game/gateField';
import { controlFor } from './game/input';
import { type CanvasOf, contextOf } from './game/kitDither';
import { clamp } from './game/kitPalette';
import { runSlots } from './game/level';
import { LEVEL_PLANS, runKitsOf } from './game/levelPlans';
import { padded } from './game/levelText';
import { drawClosing, drawFlyIn, drawOpening, type OpeningField } from './game/opening';
import type { KeyScript } from './game/playLevel';
import {
  backToStart,
  beamedOut,
  createRun,
  flight,
  leaveLevel,
  openMenu,
  pickLevel,
  type Run,
  type RunEvent,
  restartRun,
  resumeLevel,
  shut,
  skipToCard,
  startRun,
  stepRun,
} from './game/run';
import { progressPitch, runnerSounds } from './game/runnerSound';
import { cssSize, fitView as fitted, sameView, type View } from './game/view';
import {
  drawWipe,
  encodeName,
  spreadShift,
  type TitleBox,
  type WipeField,
  type WipeSurface,
  wipeAtmosphere,
  wipeField,
  wipeSurface,
} from './game/wipe';
import { useInvitation, useOwning } from './invitation';
import LevelCard from './LevelCard.vue';
import { levelKept, resumedAcross } from './leftLevel';
import { runMemory } from './runMemory';
import { type Journey, type RunPlan, routePlans, runPlan } from './runPlan';
import StartScreen from './StartScreen.vue';
import StoryGame from './StoryGame.vue';
import { soundSwitch } from './soundSwitch';
import type { StoryFigures } from './storyFigures';
import type { StoryContext, StoryLevel } from './storyLevels';
import { pageOn, seenBy } from './storyLevels';

const {
  figures,
  context,
  years = undefined,
} = defineProps<{
  figures: StoryFigures;
  context: StoryContext;
  years?: readonly YearAt[];
}>();

interface Playing {
  story: StoryLevel;
  level: Declared;
  route: KeyScript;
  final: boolean;
}

let levels: StoryLevel[] = [];

const root = useTemplateRef<HTMLElement>('root');
const canvas = useTemplateRef<HTMLCanvasElement>('canvas');
const endScreen = useTemplateRef<InstanceType<typeof EndScreen>>('endScreen');
const levelCard = useTemplateRef<InstanceType<typeof LevelCard>>('levelCard');

const phase = ref<Run['phase']>('opening');
const chrome = ref(false);
const card = ref({
  shown: false,
  light: false,
  number: '',
  name: '',
  objective: '',
  about: '',
  shift: 0,
  encoded: { width: 0, height: 0, gap: 0 },
});
const atmosphere = ref(1);
const playing = shallowRef<Playing | null>(null);
const canvasSize = ref({ width: '0px', height: '0px' });
const got = ref(0);
const total = ref(0);
const runKits = shallowRef<number[]>([]);
const stories = shallowRef<StoryLevel[]>([]);
const skipped = ref(false);
const finished = ref(false);

const journey = ref<Journey>();
const yearPlan = computed(() => runPlan(figures, context, journey.value));
const reduced = useReducedMotion();

const sounds = runnerSounds();
const { on: soundOn } = soundSwitch();
watch(soundOn, (now) => sounds.mute(!now), { immediate: true });
const invitation = useInvitation();
const owning = useOwning();
const board = useBoard();
const memory = computed(() => runMemory(context.reader.username, context.gitlabYear)(yearPlan.value));
const leftAt = ref<number>();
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
    phase.value === 'collapsing' ||
    phase.value === 'returning' ||
    phase.value === 'closing',
);
const held = ref(false);
const swapped = ref(false);
const inLevel = computed(() => ['playing', 'wiping', 'finale'].includes(phase.value));
const dashboardHref = computed(() => pageHref(context.base ?? '', 'dashboard'));

const playingOf = (shown: StoryLevel): Playing => {
  const { build, route } = LEVEL_PLANS[shown.id];
  const story = seenBy(shown, invitation.value !== undefined);
  return { story, level: build(story, yearPlan.value.context), route: route(), final: shown === levels.at(-1) };
};

const arrivalAt = (index: number) => {
  const opening = levels[index];
  if (!opening) return undefined;
  const level = playingOf(opening);
  const { spawn, LW, LH } = level.level.layout(view.H);
  const cx = clamp(spawn.x - view.W * 0.42, 0, Math.max(0, LW - view.W));
  const cy = clamp(spawn.y - view.H * 0.62, 0, Math.max(0, LH - view.H));
  point = { x: spawn.x - cx, y: spawn.y - cy - 6 };
  return level;
};

const reached = (level: StoryLevel | undefined, index: number) => {
  const kept = level && levelKept(level.id, index, invitation.value !== undefined);
  if (kept) memory.value.left.set(yearPlan.value.route, kept);
  else memory.value.left.remove();
};

const handle = (events: RunEvent[]) => {
  for (const event of events) {
    if (event.kind === 'entered') {
      const opening = event.index === 0 ? first : pending;
      const each = levels[event.index];
      playing.value = opening ?? (each ? playingOf(each) : null);
      first = undefined;
      pending = undefined;
      reached(each, event.index);
    } else if (event.kind === 'ended') playing.value = null;
  }
};

const sync = () => {
  if (!run) return;
  phase.value = run.phase;
  held.value = run.held;
  chrome.value = run.chrome;
  swapped.value = run.wipe?.swapped ?? false;
  const fade = run.wipe ? wipeAtmosphere(run.wipe.t) : 1;
  if (atmosphere.value !== fade) atmosphere.value = fade;
  const shown = run.wipe?.card ?? false;
  if (card.value.shown === shown) return;
  card.value = { ...card.value, shown };
  if (shown) sounds.play(CARD_SOUNDS.card, progressPitch(run.wipe?.to ?? run.index, levels.length));
  else if (run.phase !== 'ended') sounds.play(CARD_SOUNDS.wipeOut);
};

const gateFrame = () => {
  const frame = canvasOf(view.W, view.H);
  drawGate(contextOf(frame), gateLogin(canvasOf, view.W, view.H), {
    T: performance.now() / 1000,
    still: reduced.value,
  });
  return frame;
};

const fieldNow = () => (field ??= { W: view.W, H: view.H, cells: cellsOf(view.W, view.H) });
const scratchNow = () => (scratch ??= canvasOf(view.W, view.H));

const titleBox = (target: HTMLCanvasElement): TitleBox | undefined => {
  const box = levelCard.value?.titleBox();
  if (!box) return undefined;
  const { top } = target.getBoundingClientRect();
  return { top: (box.top - top) / view.S, bottom: (box.bottom - top) / view.S };
};

const encode = () => {
  const target = levelCard.value?.encodedTarget();
  if (!target || !wiping) return;
  const { width, height, gap } = encodeName(target, wiping.name, view.H, wiping.ink);
  card.value = { ...card.value, encoded: { width: width * view.S, height: height * view.S, gap: gap * view.S } };
};

const draw = () => {
  const target = canvas.value;
  if (!target || !run) return;
  const X = contextOf(target);
  if (run.phase === 'flying' || run.phase === 'returning') {
    base ??= gateFrame();
    drawFlyIn(X, base, fieldNow(), flight(run), point);
  } else if (run.phase === 'opening') {
    drawOpening(X, scratchNow(), fieldNow(), run.warp, point);
  } else if (run.phase === 'closing') {
    drawClosing(X, scratchNow(), fieldNow(), shut(run), point);
  } else if (run.phase === 'finale' && finale) {
    drawFinale(X, finale, run.finale, view.W, view.H);
  } else if (run.wipe && wiping) {
    wipeAt ??= wipeSurface(canvasOf, view.W, view.H);
    drawWipe(X, wipeAt, wiping, run.wipe, titleBox(target));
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
  card.value = { ...card.value, shift: spreadShift() * view.S };
  encode();
  field = undefined;
  base = undefined;
  wipeAt = undefined;
  scratch = undefined;
};

const start = () => {
  if (!run) return;
  if (run.phase === 'opening') first = arrivalAt(0);
  handle(startRun(run));
  followLink();
  sync();
};

const CARD = { wide: 860, gap: 56, width: 420, widest: 1120, top: 48, aspect: 1240 / 900 } as const;

const inView = (css: Point, w: number, h: number): Point => ({
  x: (css.x - (w - view.W * view.S) / 2) / view.S,
  y: (css.y - (h - view.H * view.S) / 2) / view.S,
});

const cardPoint = (): Point => {
  const element = root.value;
  if (!element) return { x: view.W / 2, y: view.H / 2 };
  const [w, h] = [element.clientWidth, element.clientHeight];
  const ex = Math.min(w * 0.94, CARD.widest);
  const css =
    w > CARD.wide
      ? { x: (w - ex) / 2 + ex - CARD.width / 2, y: h * 0.05 + CARD.top + (CARD.width * CARD.aspect) / 2 }
      : { x: w / 2, y: h / 2 };
  return inView(css, w, h);
};

const shownCardPoint = (): Point => {
  const element = root.value;
  const shown = endScreen.value?.collapsePoint();
  if (!element || !shown) return cardPoint();
  const { left, top } = element.getBoundingClientRect();
  return inView({ x: shown.x - left, y: shown.y - top }, element.clientWidth, element.clientHeight);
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
    about: story?.about ?? '',
    shift: spreadShift() * view.S,
    encoded: card.value.encoded,
  };
  encode();
};

const toNext = (beamed?: BeamedOut) => {
  if (!run) return;
  if (beamed) got.value = beamed.got;
  if (levels[run.index + 1]) {
    wipeTo(run.index + 1);
    sounds.play(CARD_SOUNDS.wipeIn);
  } else {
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

const pick = (index: number) => {
  if (!run) return;
  skipped.value = false;
  const arriving = arrivalAt(index);
  if (index === 0) first = arriving;
  else pending = arriving;
  base = undefined;
  handle(pickLevel(run, index));
  sync();
};

const toCard = () => {
  if (!run) return;
  skipped.value = true;
  if (!run.still)
    finale = finaleOf(canvasOf, gateFrame(), view.W, view.H, { x: view.W / 2, y: view.H / 2 }, cardPoint());
  handle(skipToCard(run));
  sync();
};

const pauseAt = (runner: Point) => {
  if (!run) return;
  handle(openMenu(run));
  if (run.held) point = runner;
  sync();
};

const resume = () => {
  if (!run) return;
  base = undefined;
  handle(resumeLevel(run));
  sync();
};

const carryOn = () => {
  if (held.value) resume();
  else if (leftAt.value !== undefined) pick(leftAt.value);
};

const toMenu = () => {
  if (!run) return;
  if (!run.still) point = shownCardPoint();
  base = undefined;
  handle(backToStart(run));
  sync();
};

let backToOwn = false;

const toOwnYear = () => {
  backToOwn = true;
  toMenu();
};

const followLink = () => {
  if (!run || linkedTo === undefined || (linkedTo !== 'card' && run.phase !== 'start')) return;
  const to = linkedTo;
  linkedTo = undefined;
  if (to === 'card') toCard();
  else pick(to);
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

const load = () => {
  levels = yearPlan.value.levels;
  total.value = levels.length;
  runKits.value = runKitsOf(levels, yearPlan.value.context);
  stories.value = levels;
  if (run) run.levels = levels.length;
};

const switchJourney = (to: Journey) => {
  if (run?.phase !== 'start') return;
  const resuming = leftAt.value !== undefined && !yearPlan.value.sample;
  journey.value = to;
  load();
  if (run.held) handle(leaveLevel(run));
  if (!resuming || yearPlan.value.sample) return;
  memory.value.left.remove();
  leftAt.value = undefined;
  pick(0);
};

const shownOn = (plan: RunPlan) => plan.levels.map(({ id }) => id);

const linkOf = (hash: string): DeepLink | undefined => {
  const routes = routePlans(figures, context);
  const linked = deepLinkAcross(hash, routes.map(shownOn));
  journey.value = linked && routes[linked.on]?.journey;
  return linked?.to;
};

const resumedOn = (routes: readonly RunPlan[]) =>
  resumedAcross(
    memory.value.left.get(),
    routes.map((plan) => ({ route: plan.route, shown: shownOn(plan) })),
  );

onMounted(() => {
  linkedTo = linkOf(window.location.hash);
  const routes = routePlans(figures, context);
  const resumed = resumedOn(routes);
  if (resumed && linkedTo === undefined) journey.value = routes[resumed.on]?.journey;
  load();
  finished.value = memory.value.finished.has();
  if (resumed && routes[resumed.on]?.journey === yearPlan.value.journey) leftAt.value = resumed.at;
  const spent = fromLoader(window.location);
  if (spent !== undefined) history.replaceState(history.state, '', spent);
  const straightIn = spent !== undefined;
  run = createRun({ levels: levels.length, still: reduced.value, straightIn });
  fitView();
  window.addEventListener('keydown', keyDown);
  resizing = new ResizeObserver(refit);
  if (root.value) resizing.observe(root.value);
  start();
  loop.start();
});

watch(reduced, (still) => {
  if (run) run.still = still;
});

watch(phase, (now) => {
  if (now === 'start' && backToOwn) {
    backToOwn = false;
    journey.value = undefined;
    load();
  }
  if (now !== 'ended') return;
  memory.value.finished.mark();
  memory.value.left.remove();
  if (yearPlan.value.sample) return;
  finished.value = true;
  leftAt.value = undefined;
  if (!skipped.value) measure('story_complete', { content_type: 'story' });
});

onUnmounted(() => {
  loop.stop();
  sounds.retire();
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
      {
        gated,
        'in-level': inLevel,
        opening: phase === 'opening',
        spread: card.shown,
        wiping: phase === 'wiping',
        swapped,
      },
    ]"
  >
    <StoryGame
      v-if="playing"
      :story="playing.story"
      :level="playing.level"
      moment="playable"
      :route="playing.route"
      :final="playing.final"
      :run-kits="runKits"
      :wiping="phase === 'wiping'"
      :atmosphere="atmosphere"
      :on-beamed-out="toNext"
      :on-restarted="again"
      :on-menu="pauseAt"
      :invitation="invitation"
      :paused="held || phase === 'start' || phase === 'closing' || phase === 'flying'"
    />
    <canvas ref="canvas" class="overlay" aria-hidden="true" :style="canvasSize" />
    <LevelCard ref="levelCard" v-bind="card" />
    <StartScreen
      v-if="phase === 'start'"
      :levels="stories"
      :dashboard-href="dashboardHref"
      :year="context.gitlabYear"
      :username="context.reader.username"
      :finished="finished"
      :invitation="invitation"
      :owned="owning"
      :from-level="held"
      :left="leftAt !== undefined && !yearPlan.sample"
      :years="years"
      :board="board"
      :journey="yearPlan.journey"
      :journeys="yearPlan.journeys"
      @play="pick(0)"
      @journey="switchJourney"
      @card="toCard"
      @level="pick"
      @resume="carryOn"
    />
    <EndScreen
      v-if="phase === 'ended' || phase === 'collapsing'"
      ref="endScreen"
      :figures="yearPlan.figures"
      :plan="yearPlan"
      :username="context.reader.username"
      :year="context.gitlabYear"
      :got="got"
      :collectibles="runSlots(runKits).length"
      :levels="total"
      :played="!skipped"
      :invitation="invitation"
      :dashboard-href="dashboardHref"
      :profile-href="pageOn(context.instanceUrl, context.reader.username)"
      :leaving="phase === 'collapsing'"
      @menu="toMenu"
      @own="toOwnYear"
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
.gated > .story-game :deep(.labels),
.gated > .story-game :deep(.invite-pill),
.gated > .story-game :deep(.rotate),
.opening > .story-game :deep(.rotate) {
  visibility: hidden;
}
.spread :deep(.hud > :not(.top-left)) {
  visibility: hidden;
}
.wiping > .story-game :deep(.tips),
.wiping > .story-game :deep(.labels),
.wiping.swapped > .story-game :deep(.caption),
.wiping > .story-game :deep(.invite-pill) {
  visibility: hidden;
  animation: none;
}
.wiping.spread:not(.swapped) > .story-game :deep(.caption) {
  animation: none;
  opacity: 0.3;
  transition: opacity 0.2s steps(2);
}
</style>

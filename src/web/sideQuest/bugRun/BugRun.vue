<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import { useReducedMotion } from '../../components/composables/useReducedMotion';
import EnterBar from '../../components/EnterBar.vue';
import RebasedButton from '../../components/rebased/RebasedButton.vue';
import { frameLoop } from '../../index/game/frameLoop';
import { controlFor, ownsKeys } from '../../index/game/input';
import { RUNNER_SOUNDS, runnerSounds } from '../../index/game/runnerSound';
import { soundSwitch } from '../../index/soundSwitch';
import TouchPad from '../../index/TouchPad.vue';
import '../../index/game/gameButtons.css';
import '../../index/game/gameTokens.css';
import { sendRound, useBoard } from './board';
import { BUG_RUN_SOUNDS, heard, type Seen, seen, swarmShare } from './bugRunSound';
import { createEffects, drawIcon, drawWorld, type Effects, ICON, type Icon, react, stepEffects } from './draw';
import PanelCard from './PanelCard.vue';
import RoundOver from './RoundOver.vue';
import { attempt, BEST_KEY, type Remembering } from './storage';
import { type Context, markSeen, type OpenedFrom, opensOn, type Phase, wayOut } from './titleCard';
import {
  advance,
  createWorld,
  type Ending,
  H,
  type Held,
  pressDrop,
  pressJump,
  STEP,
  stepWorld,
  TUNING,
  type Tuning,
  W,
  type World,
} from './world';

const props = withDefaults(
  defineProps<{
    context?: Context;
    progress?: number;
    done?: boolean;
    status?: string;
    reducedMotion?: boolean;
    seed?: number;
    tuning?: Tuning;
    touch?: boolean;
    hitboxes?: boolean;
    still?: number;
    storage?: Remembering;
  }>(),
  {
    context: 'play',
    progress: 0,
    done: false,
    status: 'Gathering your year.',
    reducedMotion: false,
    seed: undefined,
    tuning: () => TUNING,
    touch: false,
    hitboxes: false,
    still: undefined,
    storage: undefined,
  },
);

const emit = defineEmits<{ 'start-run': []; leave: [] }>();

const storage = () => props.storage ?? localStorage;
const best = ref(attempt(() => Number(storage().getItem(BEST_KEY)) || 0, 0));

const mediaReduced = useReducedMotion();
const reduced = computed(() => props.reducedMotion || mediaReduced.value);

const root = useTemplateRef<HTMLElement>('root');
const canvas = useTemplateRef<HTMLCanvasElement>('canvas');

const phase = ref<Phase>('title');
const opened = ref<OpenedFrom>('opening');
const way = computed(() => wayOut(opened.value));
const score = ref(0);
const endedBy = ref<Ending | null>(null);
const newBest = ref(false);
const onTheBoard = ref(false);
const scale = ref(1);
const board = useBoard();

const firstSeed = () => props.seed ?? Math.floor(Math.random() * 2 ** 31);
let roundSeed = firstSeed();
let round = 0;
let world: World = createWorld(roundSeed, TUNING);
let fx: Effects = createEffects(roundSeed);
let endingFor = 0;
let carry = 0;
const held: Held = { left: false, right: false, jump: false };

const NOBODY: Held = { left: false, right: false, jump: false };

const sounds = runnerSounds();
const { on: soundOn, toggle: toggleSound, sync: syncSound } = soundSwitch();
watch(soundOn, (now) => sounds.mute(!now), { immediate: true });
let was: Seen = seen(world);

const TRACK_SHARE: Readonly<Record<Phase, number>> = {
  playing: 1,
  ending: 0.5,
  title: 0.55,
  paused: 0.3,
  over: 0.5,
  still: 0,
};

const underscore = (p: Phase) => {
  sounds.share(BUG_RUN_SOUNDS.track, TRACK_SHARE[p]);
  sounds.play(BUG_RUN_SOUNDS.track);
  sounds.share(BUG_RUN_SOUNDS.swarm, p === 'playing' ? swarmShare(world) : 0);
  sounds.play(BUG_RUN_SOUNDS.swarm);
  if (p === 'playing' && world.runner.glide) sounds.play(RUNNER_SOUNDS.glide);
  else sounds.stop(RUNNER_SOUNDS.glide);
};

const release = () => Object.assign(held, NOBODY);

const fresh = () => {
  world = createWorld(roundSeed + round, props.tuning);
  fx = createEffects(roundSeed + round);
  round++;
  was = seen(world);
  score.value = 0;
  endedBy.value = null;
  onTheBoard.value = false;
  carry = 0;
};

const focusMain = async () => {
  await nextTick();
  root.value?.querySelector<HTMLElement>('.panel .enter')?.focus({ preventScroll: true });
};

const begin = () => {
  fresh();
  release();
  sounds.play(BUG_RUN_SOUNDS.begin);
  phase.value = 'playing';
  (document.activeElement as HTMLElement | null)?.blur?.();
};

const pause = () => {
  if (phase.value !== 'playing') return;
  release();
  sounds.play(BUG_RUN_SOUNDS.paused);
  phase.value = 'paused';
  focusMain();
};

const resume = () => {
  if (phase.value !== 'paused') return;
  sounds.play(BUG_RUN_SOUNDS.resumed);
  phase.value = 'playing';
};

const howToPlay = (from: OpenedFrom) => {
  opened.value = from;
  phase.value = 'title';
  focusMain();
};

const playFromCard = () => {
  if (way.value.action === 'begin') return begin();
  phase.value = 'playing';
};

const escapeCard = () => {
  const to = way.value.escape;
  if (to === 'leave') return emit('leave');
  phase.value = to;
  focusMain();
};

const finish = () => {
  phase.value = 'over';
  newBest.value = score.value > 0 && score.value > best.value;
  sounds.play(newBest.value ? BUG_RUN_SOUNDS.best : BUG_RUN_SOUNDS.over);
  if (newBest.value) {
    best.value = score.value;
    attempt(() => storage().setItem(BEST_KEY, String(score.value)), undefined);
  }
  focusMain();
};

const settle = () => {
  release();
  if (props.still !== undefined) {
    fresh();
    advance(world, props.still, NOBODY);
    world.events.length = 0;
    score.value = world.score;
    phase.value = 'still';
    return;
  }
  opened.value = 'opening';
  phase.value = opensOn(props.context, storage);
  markSeen(props.context, storage);
  fresh();
};

const paint = () => {
  const g = canvas.value?.getContext('2d');
  if (!g) return;
  const p = phase.value;
  const runner = p === 'title' ? way.value.runner : p !== 'ending' && p !== 'over';
  drawWorld(g, world, fx, { reduced: reduced.value, hitboxes: props.hitboxes, runner });
};

const tick = (dt: number) => {
  const p = phase.value;
  if (p === 'still') return paint();
  if (p === 'paused') {
    underscore(p);
    return paint();
  }
  if (p === 'title' || p === 'over') world.T += dt;
  carry += dt;
  while (carry >= STEP) {
    carry -= STEP;
    if (p === 'playing' || p === 'ending') {
      stepWorld(world, STEP, held);
      for (const { sound, pitch } of heard(world, was)) sounds.play(sound, pitch);
      was = seen(world);
    }
    react(fx, world, reduced.value);
    stepEffects(fx, STEP);
  }
  score.value = world.score;
  underscore(p);
  if (p === 'playing' && world.ended) {
    const sentIn = round;
    void sendRound(board.value, world).then((kept) => {
      if (sentIn === round) onTheBoard.value = kept;
    });
    endedBy.value = world.ended;
    phase.value = 'ending';
    endingFor = reduced.value ? 0.3 : 0.9;
  } else if (p === 'ending') {
    endingFor -= dt;
    if (endingFor <= 0) finish();
  }
  paint();
};

const loop = frameLoop(tick);

type Control = keyof Held | 'down';

const CONTROLS: Readonly<Record<string, Control>> = {
  ArrowLeft: 'left',
  a: 'left',
  A: 'left',
  ArrowRight: 'right',
  d: 'right',
  D: 'right',
  ArrowUp: 'jump',
  w: 'jump',
  W: 'jump',
  ' ': 'jump',
  ArrowDown: 'down',
  s: 'down',
  S: 'down',
};

const PAUSE = new Set(['p', 'P', 'Escape']);

const press = (control: Control) => {
  if (control === 'down') return pressDrop(world);
  if (control === 'jump' && !held.jump) pressJump(world);
  held[control] = true;
};

const keydown = (event: KeyboardEvent) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (!event.repeat && controlFor(event) === 'sound') return toggleSound();
  const control = CONTROLS[event.key];
  const onButton = ownsKeys(event.target);
  const p = phase.value;
  if (p === 'still') return;
  if (p === 'title' || p === 'over' || p === 'paused') {
    if (event.key === 'Enter' && !onButton) {
      event.preventDefault();
      if (p === 'paused') resume();
      else if (p === 'title') playFromCard();
      else begin();
    } else if (p === 'paused' && PAUSE.has(event.key)) resume();
    else if (p === 'title' && event.key === 'Escape') escapeCard();
    return;
  }
  if (phase.value !== 'playing') return;
  if (PAUSE.has(event.key)) {
    event.preventDefault();
    return pause();
  }
  if (!control || (event.key === ' ' && onButton)) return;
  event.preventDefault();
  if (!event.repeat || control !== 'down') press(control);
};

const keyup = (event: KeyboardEvent) => {
  const control = CONTROLS[event.key];
  if (control && control !== 'down') held[control] = false;
};

const hold = (thumb: 'left' | 'right' | 'jump', down: boolean) => {
  if (phase.value !== 'playing') return;
  if (down) press(thumb);
  else held[thumb] = false;
};

const drop = () => {
  if (phase.value === 'playing') press('down');
};

const scaleToFit = () => {
  const box = root.value;
  if (!box) return;
  const s = Math.min(box.clientWidth / W, box.clientHeight / H);
  scale.value = s >= 1 ? Math.floor(s) : Math.max(0.25, s);
};

let resizing: ResizeObserver | undefined;

onMounted(() => {
  syncSound();
  settle();
  scaleToFit();
  resizing = new ResizeObserver(scaleToFit);
  if (root.value) resizing.observe(root.value);
  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', blurred);
  paint();
  if (props.still === undefined) loop.start();
  if (phase.value === 'title') focusMain();
});

const blurred = () => {
  release();
  pause();
};

onUnmounted(() => {
  loop.stop();
  sounds.close();
  resizing?.disconnect();
  window.removeEventListener('keydown', keydown);
  window.removeEventListener('keyup', keyup);
  window.removeEventListener('blur', blurred);
});

watch(
  () => [props.context, props.seed, props.still] as const,
  () => {
    roundSeed = firstSeed();
    round = 0;
    loop.stop();
    settle();
    paint();
    if (props.still === undefined) loop.start();
    if (phase.value === 'title') focusMain();
  },
);

watch(
  () => props.tuning,
  (tuning) => {
    world.tuning = tuning;
  },
);

watch(() => props.hitboxes, paint);

const CARDS: ReadonlySet<Phase> = new Set(['title', 'paused', 'over']);
const stripAside = computed(() => props.context === 'gather' && scale.value < 2 && CARDS.has(phase.value));

const stageSize = computed(() => ({ width: `${W * scale.value}px`, height: `${H * scale.value}px` }));
const shown = computed(() => String(Math.min(9999, score.value)).padStart(4, '0'));
const bestShown = computed(() => String(Math.min(9999, best.value)).padStart(4, '0'));
const progressShown = computed(
  () => `${(Math.min(1, Math.max(0, props.done ? 1 : props.progress)) * 100).toFixed(1)}%`,
);

const LEGEND: readonly { icon: Icon; text: string }[] = [
  { icon: 'dot', text: 'Dots appear now and then. Grab them for 10.' },
  { icon: 'crawler', text: 'Crawlers walk and hop. Land on them for 20.' },
  { icon: 'shooter', text: 'Shooters fire beams. Land on them for 30, and dodge the beams.' },
];

const paintIcon = (icon: Icon) => (element: unknown) => {
  const g = element instanceof HTMLCanvasElement ? element.getContext('2d') : null;
  if (g) drawIcon(g, icon);
};
</script>

<template>
  <div ref="root" :class="['bug-run', 'game-tokens', { touch, 'strip-aside': stripAside }]">
    <div class="stage" :style="stageSize">
      <canvas ref="canvas" :width="W" :height="H" role="img" aria-label="Bug run" />
      <div class="hud" aria-hidden="true">
        <div><span class="lb">Score</span><span class="sc">{{ shown }}</span></div>
        <div class="r"><span class="lb">Best</span><span class="sc">{{ bestShown }}</span></div>
      </div>
      <RebasedButton
        v-if="phase !== 'still'"
        class="sound"
        category="tertiary"
        size="small"
        :aria-pressed="soundOn"
        aria-keyshortcuts="M"
        @click="toggleSound"
        >Sound <span class="state" aria-hidden="true">{{ soundOn ? 'on' : 'off' }}</span>
        <kbd aria-hidden="true">M</kbd></RebasedButton
      >
      <div v-if="context === 'gather'" class="gather">
        <div class="progress">
          <p class="line" role="status">
            <template v-if="done"><b>Your year is ready.</b> Finish the round or start now.</template>
            <template v-else><b>{{ status }}</b></template>
          </p>
          <div class="track" aria-hidden="true"><i :style="{ width: progressShown }" /></div>
        </div>
        <EnterBar v-if="done" class="start" @click="emit('start-run')">Start your run</EnterBar>
        <slot />
      </div>
    </div>

    <div v-if="phase === 'title'" class="panel">
      <PanelCard eyebrow="Rebased side quest" title="Bug run" heading="h1">
        <ul class="legend">
          <li v-for="{ icon, text } in LEGEND" :key="icon">
            <canvas :ref="paintIcon(icon)" :width="ICON.w" :height="ICON.h" aria-hidden="true" />{{ text }}
          </li>
        </ul>
        <EnterBar @click="playFromCard">{{ way.label }}</EnterBar>
        <span class="hint"
          ><kbd>←</kbd> <kbd>→</kbd> run · <kbd>↑</kbd> jump, twice, hold to glide · <kbd>↓</kbd> drop · <kbd>P</kbd>
          pause</span
        >
      </PanelCard>
    </div>

    <div v-else-if="phase === 'over'" class="panel">
      <RoundOver
        :context="context"
        :ended-by="endedBy"
        :score="shown"
        :best="bestShown"
        :new-best="newBest"
        :on-the-board="onTheBoard"
        :leaderboard="board?.leaderboard"
        @again="begin"
        @how-to-play="howToPlay('over')"
        @leave="emit('leave')"
      />
    </div>

    <div v-else-if="phase === 'paused'" class="panel">
      <PanelCard title="Paused">
        <EnterBar @click="resume">Resume</EnterBar>
        <RebasedButton class="glink" category="tertiary" @click="howToPlay('paused')">How to play</RebasedButton>
      </PanelCard>
    </div>

    <TouchPad drop @hold="hold" @drop="drop" />
  </div>
</template>

<style scoped>
.bug-run {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  min-height: 240px;
  overflow: hidden;
  container-type: size;
  background: var(--ink);
  color: var(--fg);
  font-family: var(--f-mono);
  -webkit-font-smoothing: antialiased;
  -webkit-user-select: none;
  user-select: none;
  touch-action: none;
}
.stage {
  position: relative;
}
canvas {
  display: block;
  width: 100%;
  height: 100%;
  image-rendering: pixelated;
}
.hud {
  position: absolute;
  inset: 0 0 auto;
  z-index: 1;
  display: flex;
  justify-content: space-between;
  padding: 14px 16px;
  pointer-events: none;
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.06em;
}
.sound {
  position: absolute;
  left: 50%;
  top: 12px;
  z-index: 2;
  min-height: 0;
  padding: 4px 6px;
  border: 0;
  border-radius: 0;
  background: rgba(15, 14, 19, 0.6);
  color: var(--fg2);
  font: 500 10px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  transform: translateX(-50%);
}
.sound:hover {
  background: rgba(15, 14, 19, 0.6);
  color: var(--fg);
}
.sound:focus-visible {
  outline: 2px solid var(--fg);
  outline-offset: 2px;
  box-shadow: none;
}
.sound .state {
  display: inline-block;
  min-width: 3ch;
  color: var(--fg);
}
.lb {
  display: block;
  margin-bottom: 6px;
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--fg2);
}
.sc {
  font: 600 20px / 1 var(--f-mono);
  letter-spacing: 0.04em;
  font-variant-numeric: tabular-nums;
}
.r {
  text-align: right;
}
.gather {
  position: absolute;
  left: 50%;
  top: 14px;
  z-index: 3;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 8px 12px;
  width: min(56%, 720px);
  transform: translateX(-50%);
  text-align: center;
  pointer-events: none;
}
.progress {
  display: flex;
  flex: 1 1 200px;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  max-width: 360px;
}
.line {
  margin: 0;
  overflow: hidden;
  font: 500 11px / 1.3 var(--f-mono);
  letter-spacing: 0.04em;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--fg2);
}
.line b {
  font-weight: 500;
  color: var(--fg);
}
.track {
  height: 2px;
  background: var(--fg3);
}
.track i {
  display: block;
  height: 100%;
  background: var(--fg);
}
.strip-aside .gather {
  /* A size container is the containing block of its fixed descendants. */
  position: fixed;
  top: calc(12px + env(safe-area-inset-top, 0px));
  width: min(100% - 32px, 720px);
}
.strip-aside :deep(.pad) {
  pointer-events: none;
}
.strip-aside :deep(.thumb) {
  pointer-events: auto;
}
.gather .start {
  width: auto;
  height: 28px;
  padding: 0 36px 0 12px;
  font-size: 12px;
  pointer-events: auto;
}
.gather .start :deep(.key) {
  width: 28px;
}
.gather .start :deep(.key)::before {
  width: 16px;
  height: 16px;
}
.panel {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(11, 12, 34, 0.72);
}
.strip-aside .panel {
  padding-top: calc(48px + env(safe-area-inset-top, 0px));
}
.legend {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
  font: 500 12px / 1.3 var(--f-mono);
  color: var(--fg2);
}
.legend li {
  display: flex;
  align-items: center;
  gap: 10px;
}
.legend canvas {
  flex: none;
  width: 32px;
  height: 20px;
}
.hint {
  margin: 0;
  font: 500 11px / 1.5 var(--f-mono);
  letter-spacing: 0.04em;
  color: var(--fg2);
}
kbd {
  padding: 1px 5px;
  border: 1px solid var(--fg3);
  font: inherit;
  color: var(--fg);
}
.sound kbd {
  margin-left: 2px;
  padding: 2px 4px 1px;
  font-size: 10px;
}
.touch :deep(.pad) {
  display: flex;
}
</style>

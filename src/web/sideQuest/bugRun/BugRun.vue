<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import { useReducedMotion } from '../../components/composables/useReducedMotion';
import EnterBar from '../../components/EnterBar.vue';
import RebasedButton from '../../components/rebased/RebasedButton.vue';
import { frameLoop } from '../../index/game/frameLoop';
import { ownsKeys } from '../../index/game/input';
import TouchPad from '../../index/TouchPad.vue';
import '../../index/game/gameButtons.css';
import '../../index/game/gameTokens.css';
import { sendRound, useBoard } from './board';
import { createEffects, drawIcon, drawWorld, type Effects, ICON, type Icon, react, stepEffects } from './draw';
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

type Remembering = Pick<Storage, 'getItem' | 'setItem'>;
type Phase = 'title' | 'playing' | 'paused' | 'ending' | 'over' | 'still';

const props = withDefaults(
  defineProps<{
    context?: 'play' | 'gather';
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

const BEST_KEY = 'rebased:bug-run:best';

// A browser that blocks storage, or Safari in a private window, throws on reaching it.
const attempt = <T>(reach: () => T, otherwise: T): T => {
  try {
    return reach();
  } catch {
    return otherwise;
  }
};

const storage = () => props.storage ?? localStorage;
const best = ref(attempt(() => Number(storage().getItem(BEST_KEY)) || 0, 0));

const mediaReduced = useReducedMotion();
const reduced = computed(() => props.reducedMotion || mediaReduced.value);

const root = useTemplateRef<HTMLElement>('root');
const canvas = useTemplateRef<HTMLCanvasElement>('canvas');

const phase = ref<Phase>('title');
const score = ref(0);
const endedBy = ref<Ending | null>(null);
const newBest = ref(false);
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

const release = () => Object.assign(held, NOBODY);

const fresh = () => {
  world = createWorld(roundSeed + round, props.tuning);
  fx = createEffects(roundSeed + round);
  round++;
  score.value = 0;
  endedBy.value = null;
  carry = 0;
};

const focusMain = async () => {
  await nextTick();
  root.value?.querySelector<HTMLElement>('.panel .enter')?.focus({ preventScroll: true });
};

const begin = () => {
  fresh();
  release();
  phase.value = 'playing';
  (document.activeElement as HTMLElement | null)?.blur?.();
};

const pause = () => {
  if (phase.value !== 'playing') return;
  release();
  phase.value = 'paused';
  focusMain();
};

const resume = () => {
  if (phase.value === 'paused') phase.value = 'playing';
};

const finish = () => {
  phase.value = 'over';
  newBest.value = score.value > 0 && score.value > best.value;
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
  phase.value = props.context === 'play' ? 'title' : 'playing';
  fresh();
};

const paint = () => {
  const g = canvas.value?.getContext('2d');
  if (!g) return;
  const runner = phase.value !== 'ending' && phase.value !== 'over';
  drawWorld(g, world, fx, { reduced: reduced.value, hitboxes: props.hitboxes, runner });
};

const tick = (dt: number) => {
  const p = phase.value;
  if (p === 'paused' || p === 'still') return paint();
  if (p === 'title' || p === 'over') world.T += dt;
  carry += dt;
  while (carry >= STEP) {
    carry -= STEP;
    if (p === 'playing' || p === 'ending') stepWorld(world, STEP, held);
    react(fx, world, reduced.value);
    stepEffects(fx, STEP);
  }
  score.value = world.score;
  if (p === 'playing' && world.ended) {
    sendRound(board.value, world);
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
  const control = CONTROLS[event.key];
  const onButton = ownsKeys(event.target);
  const p = phase.value;
  if (p === 'still') return;
  if (p === 'title' || p === 'over' || p === 'paused') {
    if (event.key === 'Enter' && !onButton) {
      event.preventDefault();
      if (p === 'paused') resume();
      else begin();
    } else if (p === 'paused' && PAUSE.has(event.key)) resume();
    else if (p === 'title' && event.key === 'Escape') emit('leave');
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

const stageSize = computed(() => ({ width: `${W * scale.value}px`, height: `${H * scale.value}px` }));
const shown = computed(() => String(Math.min(9999, score.value)).padStart(4, '0'));
const bestShown = computed(() => String(Math.min(9999, best.value)).padStart(4, '0'));
const progressShown = computed(
  () => `${(Math.min(1, Math.max(0, props.done ? 1 : props.progress)) * 100).toFixed(1)}%`,
);

const ENDINGS: Readonly<Record<Ending, string>> = {
  crawler: 'A crawler got you',
  shooter: 'A shooter got you',
  beam: 'A beam got you',
};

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
  <div ref="root" :class="['bug-run', 'game-tokens', { touch }]">
    <div class="stage" :style="stageSize">
      <canvas ref="canvas" :width="W" :height="H" role="img" aria-label="Bug run" />
      <div class="hud" aria-hidden="true">
        <div><span class="lb">Score</span><span class="sc">{{ shown }}</span></div>
        <div class="r"><span class="lb">Best</span><span class="sc">{{ bestShown }}</span></div>
      </div>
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
      <div class="card">
        <p class="eyb">Rebased side quest</p>
        <h1>Bug run</h1>
        <ul class="legend">
          <li v-for="{ icon, text } in LEGEND" :key="icon">
            <canvas :ref="paintIcon(icon)" :width="ICON.w" :height="ICON.h" aria-hidden="true" />{{ text }}
          </li>
        </ul>
        <EnterBar @click="begin">Play</EnterBar>
        <span class="hint"
          ><kbd>←</kbd> <kbd>→</kbd> run · <kbd>↑</kbd> jump, twice, hold to glide · <kbd>↓</kbd> drop · <kbd>P</kbd>
          pause</span
        >
      </div>
    </div>

    <div v-else-if="phase === 'over'" class="panel">
      <div class="card">
        <p class="eyb">{{ endedBy ? ENDINGS[endedBy] : '' }}</p>
        <h2>Round over</h2>
        <span class="big">{{ shown }}</span>
        <p class="note">{{ newBest ? 'New best' : `Best ${bestShown}` }}</p>
        <EnterBar @click="begin">Play again</EnterBar>
        <RebasedButton v-if="context === 'play'" class="glink" category="tertiary" @click="emit('leave')"
          >Main menu</RebasedButton
        >
      </div>
    </div>

    <div v-else-if="phase === 'paused'" class="panel">
      <div class="card">
        <h2>Paused</h2>
        <EnterBar @click="resume">Resume</EnterBar>
      </div>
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
.card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: clamp(8px, 3cqh, 14px);
  width: 100%;
  max-width: 420px;
}
.eyb {
  margin: 0;
  font: 500 11px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  color: var(--fg2);
}
h1,
h2 {
  margin: 0;
  font: 600 clamp(32px, 12cqh, 56px) / 0.92 var(--f-sans);
  letter-spacing: -0.045em;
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
.big {
  font: 600 clamp(28px, 9cqh, 40px) / 1 var(--f-mono);
  letter-spacing: 0.02em;
  font-variant-numeric: tabular-nums;
}
.note {
  margin: 0;
  font: 500 13px / 1.6 var(--f-mono);
  color: var(--fg2);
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
.touch :deep(.pad) {
  display: flex;
}
</style>

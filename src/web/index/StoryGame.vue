<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { useReducedMotion } from '../components/composables/useReducedMotion';
import GameHud from './GameHud.vue';
import './game/gameTokens.css';
import { rng } from '~/shared/seededRandom';
import { type Band, bandOf } from './game/captionBand';
import { drawPlay, type Surface, surfaceFor } from './game/draw';
import {
  activeTip,
  collected,
  type Declared,
  enter,
  type Play,
  poppedSlot,
  pressJump,
  resizePlay,
  restart,
  SH,
  SW,
  skip,
  slotsFilled,
  stepPlay,
} from './game/engine';
import type { BeamedOut } from './game/finale';
import { frameLoop } from './game/frameLoop';
import type { Point } from './game/gateField';
import { COARSE, controlFor, controlOf, PHONE_SIDEWAYS, PORTRAIT_TOUCH, scrollsThePage } from './game/input';
import { Vb } from './game/kitPalette';
import { arrivalAnnouncement, listed, type ReadLine } from './game/levelText';
import { atMoment, type KeyScript, type Moment } from './game/playLevel';
import { RUNNER_SOUNDS, type RunnerSound, runnerSounds } from './game/runnerSound';
import { cssSize, fitView as fitted, sameView, type View } from './game/view';
import { encodeName } from './game/wipe';
import { type Invitation, pillOf } from './invitation';
import LevelCaption from './LevelCaption.vue';
import { pinnedLabels } from './labelPlacement';
import PlayYourOwn from './PlayYourOwn.vue';
import { soundSwitch } from './soundSwitch';
import type { StoryLevel } from './storyLevels';
import TouchPad from './TouchPad.vue';
import { clearOfCaption } from './tipClearance';
import { type Box, nearRunner } from './toastPlacement';

const {
  story,
  level,
  moment,
  route,
  onBeamedOut = undefined,
  onRestarted = undefined,
  onMenu = undefined,
  atmosphere = 1,
  invitation = undefined,
  final = false,
  wiping = false,
  gated = false,
  paused = false,
  runKits = undefined,
} = defineProps<{
  story: StoryLevel;
  level: Declared;
  moment: Moment;
  route: KeyScript;
  onBeamedOut?: (beamed: BeamedOut) => void;
  onRestarted?: () => void;
  onMenu?: (runner: Point) => void;
  atmosphere?: number;
  invitation?: Invitation;
  final?: boolean;
  wiping?: boolean;
  gated?: boolean;
  paused?: boolean;
  runKits?: readonly number[];
}>();

const pill = computed(() => pillOf(invitation, 'level'));

const BEAT_AFTER_BEAM_OUT = 900;
const GRAIN_TILE = 220;
const TOAST_SHOWN = 2600;
const TOAST_EDGE = 18;
const TOAST_TOP = 64;
const FLIGHT_LEAD = 400;

const root = useTemplateRef<HTMLElement>('root');
const canvas = useTemplateRef<HTMLCanvasElement>('canvas');
const grain = useTemplateRef<HTMLCanvasElement>('grain');
const encodedCanvas = useTemplateRef<HTMLCanvasElement>('encodedCanvas');

const done = ref(false);
const counted = ref<number>();
const reveal = ref('');
const revealing = ref(false);
const held = ref(false);
const encoded = ref({ width: 0, height: 0, gap: 0 });
const carried = ref<boolean[]>([]);
const popped = ref<number>();
const toast = ref<{ text: string; key: number } | null>(null);
const toastAt = shallowRef<{ left: number; top: number } | null>(null);
const spokenText = ref('');
const tip = shallowRef<{ id: string; key: string; text: string; x: number; y: number; stem: number } | null>(null);
const tipBox = ref<HTMLElement>();
const read = shallowRef<ReadLine[]>([]);
const labels = shallowRef<{ id: string; text: string; left: number; top: number; shown: boolean }[]>([]);
const canvasSize = ref({ width: '0px', height: '0px' });

let play: Play | undefined;

const sounds = runnerSounds();
const { on: soundOn, toggle: onSound, sync: syncSound } = soundSwitch();
syncSound();
watch(soundOn, (now) => sounds.mute(!now), { immediate: true });

const looping: { ambient?: RunnerSound; layer?: RunnerSound } = {};

const under = (slot: keyof typeof looping, next: RunnerSound | undefined, share = 1) => {
  const now = looping[slot];
  if (now && now !== next) sounds.stop(now);
  looping[slot] = next;
  if (!next) return;
  sounds.share(next, share);
  sounds.play(next);
};

const reduced = useReducedMotion();
watch(reduced, (still) => {
  if (play) play.still = still;
});
let surface: Surface | undefined;
let view: View = { W: 480, H: 300, S: 1 };
let toasts = 0;
let toastAnchor: Box | undefined;
let toastUntil = 0;
let toastMark: string | undefined;
let flying: ReadLine | undefined;
let laidOutBand: Band | null = null;
let speaking = 0;
let coarse: MediaQueryList | undefined;
let portrait: MediaQueryList | undefined;
let sideways: MediaQueryList | undefined;

const canvasOf = (width: number, height: number) =>
  Object.assign(document.createElement('canvas'), { width: Math.max(1, width | 0), height: Math.max(1, height | 0) });

const speak = (text: string) => {
  clearTimeout(speaking);
  speaking = window.setTimeout(() => {
    spokenText.value = '';
    requestAnimationFrame(() => {
      spokenText.value = text;
    });
  }, 80);
};

const TIP_HEIGHT = 33;

const within = (frame: DOMRect, { left, right, top, bottom }: DOMRect): Box => ({
  left: left - frame.left,
  right: right - frame.left,
  top: top - frame.top,
  bottom: bottom - frame.top,
});

const shownCaption = (element: HTMLElement) => {
  const caption = element.querySelector<HTMLElement>('.caption');
  return caption && !caption.classList.contains('dim') ? caption : undefined;
};

const captionBox = (element: HTMLElement) => {
  const caption = shownCaption(element);
  return caption && within(element.getBoundingClientRect(), caption.getBoundingClientRect());
};

const captionLines = (element: HTMLElement): Box[] => {
  const caption = shownCaption(element);
  if (!caption) return [];
  const frame = element.getBoundingClientRect();
  const range = document.createRange();
  return [...caption.children].flatMap((line) => {
    range.selectNodeContents(line);
    return [...range.getClientRects()]
      .filter(({ width, height }) => width > 0 && height > 0)
      .map((rect) => within(frame, rect));
  });
};

const toastFrame = (element: HTMLElement): Box => {
  const frame = element.getBoundingClientRect();
  const floors = [...element.querySelectorAll('.hud .bottom-right, .pad')]
    .map((below) => below.getBoundingClientRect())
    .filter(({ height }) => height > 0)
    .map(({ top }) => top - frame.top);
  return {
    left: TOAST_EDGE,
    right: element.clientWidth - TOAST_EDGE,
    top: TOAST_TOP,
    bottom: Math.min(element.clientHeight, ...floors) - TOAST_EDGE,
  };
};

const worldOrigin = (element: HTMLElement) => ({
  left: (element.clientWidth - view.W * view.S) / 2,
  top: (element.clientHeight - view.H * view.S) / 2,
});

const runnerBox = (now: Play, element: HTMLElement): Box => {
  const origin = worldOrigin(element);
  const x = origin.left + (Math.round(now.runner.x) - Math.round(now.cam)) * view.S;
  const feet = origin.top + (Math.round(now.runner.y) - Math.round(now.camY)) * view.S;
  const half = (SW * view.S) / 2;
  return { left: x - half, right: x + half, top: feet - SH * view.S, bottom: feet };
};

const placeToast = (now: Play) => {
  const element = root.value;
  const shown = element?.querySelector<HTMLElement>('.hud .toast');
  if (!element || !shown || (!reduced.value && performance.now() > toastUntil)) return;
  if (!toastAnchor || !reduced.value) toastAnchor = runnerBox(now, element);
  const { left, top } = nearRunner(
    { width: shown.offsetWidth, height: shown.offsetHeight },
    toastAnchor,
    captionLines(element),
    toastFrame(element),
    sideways?.matches ?? false,
  );
  const placed = { left: Math.round(left), top: Math.round(top) };
  if (toastAt.value?.left !== placed.left || toastAt.value?.top !== placed.top) toastAt.value = placed;
};

let captionResized: ResizeObserver | undefined;
let sized: Element | null = null;

const measureBand = () => {
  const element = root.value;
  const caption = element?.querySelector<HTMLElement>('.caption') ?? null;
  if (caption !== sized) {
    if (sized) captionResized?.unobserve(sized);
    if (caption) captionResized?.observe(caption);
    sized = caption;
  }
  laidOutBand =
    element && caption
      ? bandOf(
          {
            left: caption.offsetLeft,
            top: caption.offsetTop,
            width: caption.offsetWidth,
            height: caption.offsetHeight,
          },
          worldOrigin(element),
          view.S,
        )
      : null;
};

const captionShown = computed(() => !gated && !wiping && !held.value);

const shownBand = (element: HTMLElement): Band | null => {
  const caption = element.querySelector<HTMLElement>('.caption');
  if (!laidOutBand || !caption || !captionShown.value) return null;
  const alpha = Number(getComputedStyle(caption).opacity);
  return alpha > 0 ? { ...laidOutBand, alpha } : null;
};

const placeTip = (now: Play) => {
  const active = activeTip(now);
  const element = root.value;
  if (!active || !element) {
    tip.value = null;
    return;
  }
  const { left, top } = worldOrigin(element);
  const x = Math.round(left + (active.x - Math.round(now.cam)) * view.S);
  const shown = tip.value?.id === active.id ? tipBox.value : undefined;
  const { y, stem } = clearOfCaption(
    {
      x,
      y: Math.round(top + (active.y - Math.round(now.camY)) * view.S),
      width: shown?.offsetWidth ?? Number.POSITIVE_INFINITY,
      height: shown?.offsetHeight ?? TIP_HEIGHT,
    },
    captionBox(element),
  );
  tip.value = { id: active.id, key: coarse?.matches ? active.touchKey : active.key, text: active.text, x, y, stem };
};

const boxOf = (element: HTMLElement, selector: string): Box[] => {
  const frame = element.getBoundingClientRect();
  return [...element.querySelectorAll(selector)]
    .map((each) => each.getBoundingClientRect())
    .filter(({ width, height }) => width > 0 && height > 0)
    .map((rect) => within(frame, rect));
};

const placeLabels = (now: Play) => {
  const element = root.value;
  if (!element) return;
  const sizes = new Map(
    [...element.querySelectorAll<HTMLElement>('.labels .label')].map((shown) => [
      shown.dataset.id,
      { width: shown.offsetWidth, height: shown.offsetHeight },
    ]),
  );
  const toastShown = !!toast.value && (reduced.value || performance.now() < toastUntil);
  const toasting = toastShown ? toastMark : undefined;
  const { left, top } = worldOrigin(element);
  const seen = now.labels.flatMap((mark) => {
    const size = sizes.get(mark.id);
    if (!size || mark.id === toasting) return [];
    const x = left + (mark.x - Math.round(now.cam)) * view.S;
    const y = top + (mark.top - Math.round(now.camY)) * view.S;
    return [{ id: mark.id, x, y, ...size }];
  });
  const runner = runnerBox(now, element);
  const placed = pinnedLabels(
    seen,
    [...captionLines(element), runner, ...boxOf(element, toastShown ? '.hud .toast.placed, .tips .tip' : '.tips .tip')],
    toastFrame(element),
    (runner.left + runner.right) / 2,
  );
  const next = now.labels.map(({ id, text }) => {
    const at = placed.get(id);
    return { id, text, left: at?.left ?? 0, top: at?.top ?? 0, shown: !!at };
  });
  const same =
    next.length === labels.value.length &&
    next.every((label, i) => {
      const was = labels.value[i];
      return (
        was?.id === label.id &&
        was.text === label.text &&
        was.left === label.left &&
        was.top === label.top &&
        was.shown === label.shown
      );
    });
  if (!same) labels.value = next;
  if (now.labels.some(({ id }) => !sizes.has(id))) void nextTick(() => play && placeLabels(play));
};

const land = () => {
  if (!flying) return;
  const shown = root.value?.querySelector('.hud .toast.placed')?.getBoundingClientRect();
  read.value = [...read.value, { ...flying, from: shown && { left: shown.left, top: shown.top } }];
  flying = undefined;
};

const uncover = (now: Play, id: string, live: boolean) => {
  const mark = now.labels.find((each) => each.id === id);
  const line = mark && listed(read.value, mark);
  if (!line) return;
  if (live && !reduced.value) flying = line;
  else read.value = [...read.value, line];
};

const runnerOnScreen = (now: Play) => ({
  x: Math.round(now.runner.x) - Math.round(now.cam),
  y: Math.round(now.runner.y) - Math.round(now.camY) - 6,
});

const sync = (now: Play, live: boolean) => {
  done.value = now.level.done;
  counted.value = now.level.counted;
  revealing.value = !!now.level.reveal;
  reveal.value = now.level.reveal ?? (now.level.captionHeld ? reveal.value : '');
  held.value = !!now.level.captionHeld;
  carried.value = slotsFilled(now);
  popped.value = poppedSlot(now);
  for (const event of paused ? [] : now.events.splice(0)) {
    if (event.kind === 'toast') {
      land();
      toast.value = { text: event.text, key: ++toasts };
      toastAt.value = null;
      toastAnchor = undefined;
      toastUntil = performance.now() + TOAST_SHOWN;
      toastMark = event.mark;
      if (event.mark) uncover(now, event.mark, live);
      void nextTick(() => play && placeToast(play));
      if (live) speak(event.text);
    } else if (event.kind === 'entered') {
      void nextTick(placeAroundCaption);
      toast.value = null;
      flying = undefined;
      read.value = [];
      if (live) speak(arrivalAnnouncement(story));
    } else if (live && event.kind === 'announce') speak(event.text);
    else if (live && event.kind === 'sound') sounds.play(event.sound, event.pitch);
    else if (live && event.kind === 'beamed-out' && onBeamedOut) {
      bandless();
      onBeamedOut({
        got: collected(now),
        at: runnerOnScreen(now),
        frame: canvas.value,
      });
    } else if (live && event.kind === 'beamed-out') window.setTimeout(() => enter(now, now.level), BEAT_AFTER_BEAM_OUT);
  }
  if (live && now.runner.glide) sounds.play(RUNNER_SOUNDS.glide);
  else sounds.stop(RUNNER_SOUNDS.glide);
  under('ambient', live ? now.level.ambient : undefined, now.level.ambientShare);
  under('layer', live ? now.level.layer : undefined, now.level.layerShare);
  placeTip(now);
  placeToast(now);
  placeLabels(now);
  if (flying && performance.now() > toastUntil - FLIGHT_LEAD) land();
};

const paintGrain = () => {
  const element = grain.value;
  const holder = root.value;
  if (!element || !holder) return;
  element.width = holder.clientWidth + 120;
  element.height = holder.clientHeight + 120;
  const tile = canvasOf(GRAIN_TILE, GRAIN_TILE);
  const g = tile.getContext('2d');
  const context = element.getContext('2d');
  if (!g || !context) return;
  const image = g.createImageData(GRAIN_TILE, GRAIN_TILE);
  const random = rng(7);
  for (let i = 0; i < image.data.length; i += 4) {
    const value = Math.round(random() * 255);
    image.data.fill(value, i, i + 3);
    image.data[i + 3] = 255;
  }
  g.putImageData(image, 0, 0);
  const pattern = context.createPattern(tile, 'repeat');
  if (!pattern) return;
  context.fillStyle = pattern;
  context.fillRect(0, 0, element.width, element.height);
};

const fitView = () => {
  const element = root.value;
  const target = canvas.value;
  if (!element || !target) return;
  view = fitted(element);
  surface = surfaceFor(target, canvasOf, view.W, view.H);
  canvasSize.value = cssSize(view);
  toastAnchor = undefined;
  void nextTick(placeAroundCaption);
  paintGrain();
  encodeReveal();
};

/** The class name in the Duo encoder, small above the title, as the level card sets a level's name. */
const encodeReveal = () => {
  const target = encodedCanvas.value;
  if (!target) return;
  const { width, height, gap } = encodeName(target, reveal.value, view.H, Vb[11]);
  encoded.value = { width: width * view.S, height: height * view.S, gap: gap * view.S };
};

watch(reveal, () => nextTick(encodeReveal));

const bandless = () => {
  if (!play || !surface) return;
  play.band = null;
  drawPlay(surface, play, atmosphere);
};

const redraw = () => {
  if (!play || !surface || !root.value) return;
  play.band = shownBand(root.value);
  drawPlay(surface, play, atmosphere);
};

const placeAroundCaption = () => {
  measureBand();
  if (!play) return;
  placeToast(play);
  placeLabels(play);
  redraw();
};

watch(captionShown, () => redraw());

const draw = () => {
  if (!play || !surface) return;
  play.band = root.value ? shownBand(root.value) : null;
  drawPlay(surface, play, atmosphere);
  sync(play, loop.running);
};

const loop = frameLoop((dt) => {
  if (!play) return;
  play.paused = portrait?.matches ?? false;
  play.wiping = wiping;
  stepPlay(play, dt);
  draw();
});

const live = () => {
  if (play && !paused) loop.start();
};

const start = () => {
  fitView();
  play = atMoment(level, moment, route, {
    view: { W: view.W, H: view.H },
    still: reduced.value,
    final,
    runKits,
  });
  if (moment === 'playable') live();
  draw();
};

const refit = () => {
  if (!play || !root.value || sameView(fitted(root.value), view)) return;
  if (!loop.running && !paused) {
    start();
    return;
  }
  fitView();
  resizePlay(play, { W: view.W, H: view.H });
  if (paused) draw();
};

const askForMenu = () => {
  if (play && !paused) onMenu?.(runnerOnScreen(play));
};

const keyDown = (event: KeyboardEvent) => {
  if (event.key === 'Escape' && onMenu) {
    event.preventDefault();
    if (!event.repeat) askForMenu();
    return;
  }
  if (!play || paused) return;
  const control = controlFor(event);
  if (!control) {
    if (scrollsThePage(event)) event.preventDefault();
    return;
  }
  event.preventDefault();
  sounds.wake();
  live();
  if (control === 'restart') {
    if (!event.repeat) onRestart();
    return;
  }
  if (control === 'sound') {
    if (!event.repeat) onSound();
    return;
  }
  if (control === 'skip') {
    if (!event.repeat) onSkip();
    return;
  }
  play.held[control] = true;
  if (control === 'jump' && !event.repeat) pressJump(play);
};

const keyUp = (event: KeyboardEvent) => {
  const control = controlOf(event.key);
  if (!play || !control || control === 'restart' || control === 'skip' || control === 'sound' || paused) return;
  play.held[control] = false;
};

const letGo = () => {
  if (!play) return;
  play.held = { left: false, right: false, jump: false };
  play.touchDir = 0;
};

const hold = (thumb: 'left' | 'right' | 'jump', down: boolean) => {
  if (!play || paused) return;
  sounds.wake();
  live();
  if (thumb === 'jump') {
    if (down) pressJump(play);
    play.held.jump = down;
  } else play.touchDir = down ? (thumb === 'left' ? -1 : 1) : 0;
};

const onSkip = () => {
  if (!play || paused) return;
  live();
  skip(play);
};

const onRestart = () => {
  if (!play || paused) return;
  live();
  restart(play);
  onRestarted?.();
};

watch(
  () => paused,
  (now) => {
    if (!now) return live();
    loop.stop();
    sounds.stop(RUNNER_SOUNDS.glide);
    under('ambient', undefined);
    under('layer', undefined);
    letGo();
  },
);

watch(
  () => level,
  (next) => {
    if (!play || play.level === next) return;
    play.final = final;
    enter(play, next);
    draw();
  },
);

const orientationChanged = () => window.setTimeout(refit, 350);

defineExpose({
  band: () => play?.band ?? null,
  runner: () => (play && root.value && !play.runner.hidden ? runnerBox(play, root.value) : null),
  collectible: () => {
    const now = play;
    const art = now?.level.geometry.collectible;
    if (!now || !root.value || !art || art.got) return null;
    const { left, top } = worldOrigin(root.value);
    const x = (world: number) => left + (world - Math.round(now.cam)) * view.S;
    const y = (world: number) => top + (world - Math.round(now.camY)) * view.S;
    return { left: x(art.x - 8), right: x(art.x + 8), top: y(art.y - 10), bottom: y(art.ledgeY) };
  },
  redrawn: ({ band = true, runner = true, collectible = true, objects = true, bandAlpha = 1 }) => {
    if (!play || !surface) return;
    const { level } = play;
    const art = level.geometry.collectible;
    const kept = { band: play.band, hidden: play.runner.hidden, got: art?.got ?? false, live: level.live };
    if (!band) play.band = null;
    else if (play.band) play.band = { ...play.band, alpha: play.band.alpha * bandAlpha };
    if (!runner) play.runner.hidden = true;
    if (!collectible && art) art.got = true;
    if (!objects) level.live = () => undefined;
    drawPlay(surface, play, atmosphere);
    play.band = kept.band;
    play.runner.hidden = kept.hidden;
    if (art) art.got = kept.got;
    level.live = kept.live;
  },
});

onMounted(() => {
  coarse = window.matchMedia(COARSE);
  portrait = window.matchMedia(PORTRAIT_TOUCH);
  sideways = window.matchMedia(PHONE_SIDEWAYS);
  start();
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', letGo);
  window.addEventListener('resize', refit);
  window.addEventListener('orientationchange', orientationChanged);
  document.fonts?.addEventListener('loadingdone', placeAroundCaption);
  captionResized = new ResizeObserver(placeAroundCaption);
  measureBand();
});

onUnmounted(() => {
  loop.stop();
  sounds.retire();
  clearTimeout(speaking);
  window.removeEventListener('keydown', keyDown);
  window.removeEventListener('keyup', keyUp);
  window.removeEventListener('blur', letGo);
  window.removeEventListener('resize', refit);
  window.removeEventListener('orientationchange', orientationChanged);
  document.fonts?.removeEventListener('loadingdone', placeAroundCaption);
  captionResized?.disconnect();
});
</script>

<template>
  <div ref="root" class="story-game game-tokens gl-dark-scope">
    <canvas ref="canvas" class="world" aria-hidden="true" :style="canvasSize" />
    <canvas ref="grain" class="grain" aria-hidden="true" />
    <div class="vignette" aria-hidden="true"></div>
    <GameHud
      :story="story"
      :done="done"
      :carried="carried"
      :popped="popped"
      :toast="toast"
      :toast-at="toastAt"
      :menu="onMenu !== undefined"
      :sound="soundOn"
      @sound="onSound"
      @skip="onSkip"
      @restart="onRestart"
      @menu="askForMenu"
    />
    <div class="tips" aria-hidden="true">
      <div
        v-if="tip"
        :key="tip.id"
        ref="tipBox"
        class="tip"
        :class="{ stemless: tip.stem === 0 }"
        :style="{
          transform: `translate(${tip.x}px, ${tip.y}px) translate(-50%, calc(-100% - 30px))`,
          '--stem': `${tip.stem}px`,
        }"
      >
        <kbd v-if="tip.key">{{ tip.key }}</kbd><span>{{ tip.text }}</span><i></i>
      </div>
    </div>
    <div class="labels" aria-hidden="true">
      <div
        v-for="label in labels"
        :key="label.id"
        :data-id="label.id"
        :class="['label', { shown: label.shown }]"
        :style="{ transform: `translate(${label.left}px, ${label.top}px)` }"
      >
        {{ label.text }}
      </div>
    </div>
    <LevelCaption :key="story.id" :class="{ dim: held }" :story="story" :done="done" :counted="counted" :read="read" />
    <div class="reveal" :class="{ on: revealing }" aria-hidden="true">
      <p :style="{ '--lift': `${encoded.height ? encoded.height + encoded.gap : 0}px` }">
        <canvas
          ref="encodedCanvas"
          :style="{
            width: `${encoded.width}px`,
            height: `${encoded.height}px`,
            marginBottom: `${encoded.height ? encoded.gap : 0}px`,
          }"
        /><b>{{ reveal }}</b>
      </p>
    </div>
    <div class="rotate" role="status">
      <div><i></i><b>Turn your phone sideways</b><span>Rebased plays in landscape</span></div>
    </div>
    <PlayYourOwn v-if="pill" :pill="pill" />
    <TouchPad @hold="hold" />
    <p class="gl-sr-only" aria-live="polite">{{ spokenText }}</p>
  </div>
</template>

<style scoped>
.story-game {
  position: relative;
  width: 100%;
  height: 100dvh;
  overflow: hidden;
  background: var(--ink);
  color: var(--fg);
  font-family: var(--f-mono);
  -webkit-font-smoothing: antialiased;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}
.story-game :deep(kbd) {
  font: inherit;
  padding: 2px 5px 1px;
  border: 1px solid var(--fg3);
  border-bottom-width: 2px;
  color: var(--fg);
  background: rgba(11, 12, 34, 0.6);
}
.world {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  image-rendering: pixelated;
  display: block;
  touch-action: none;
  -webkit-touch-callout: none;
}
.grain {
  position: absolute;
  inset: -60px;
  pointer-events: none;
  z-index: 2;
  opacity: 0.07;
  mix-blend-mode: overlay;
}
.vignette {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 2;
  background: radial-gradient(130% 95% at 50% 45%, transparent 58%, rgba(0, 0, 0, 0.32));
}
.tips {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 4;
  pointer-events: none;
}
.tip {
  position: absolute;
  left: 0;
  top: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 9px;
  background: rgba(11, 12, 34, 0.78);
  border: 1px solid var(--fg3);
  font: 500 12px / 1.3 var(--f-mono);
  letter-spacing: 0.02em;
  white-space: nowrap;
}
.tip kbd {
  background: var(--fg);
  color: var(--bg);
  border: 0;
  padding: 3px 6px 2px;
  font-weight: 600;
}
.tip i {
  position: absolute;
  left: 50%;
  top: 100%;
  width: 1px;
  height: var(--stem, 26px);
  background: linear-gradient(var(--fg2), transparent);
}
.tip::after {
  content: "";
  position: absolute;
  left: 50%;
  top: calc(100% + var(--stem, 26px));
  width: 3px;
  height: 3px;
  margin-left: -1px;
  background: var(--fg);
}
.tip.stemless i,
.tip.stemless::after {
  display: none;
}
.labels {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 3;
  pointer-events: none;
}
.label {
  position: absolute;
  left: 0;
  top: 0;
  visibility: hidden;
  max-width: 22ch;
  padding: 3px 6px;
  overflow: hidden;
  background: rgba(11, 12, 34, 0.5);
  color: var(--fg2);
  font: 500 11px / 1.2 var(--f-mono);
  letter-spacing: 0.06em;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.label.shown {
  visibility: inherit;
  animation: label 0.4s steps(4) both;
}
@keyframes label {
  0% {
    opacity: 0;
    translate: 0 3px;
  }
}
.dim {
  visibility: hidden;
  animation: none;
}
.reveal {
  position: absolute;
  inset: 0;
  z-index: 6;
  display: grid;
  place-items: start center;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.25s steps(3);
}
.reveal.on {
  opacity: 1;
}
.reveal p {
  margin: calc(22vh - var(--lift, 0px)) 0 0;
  text-align: center;
}
.reveal canvas {
  display: block;
  margin: 0 auto;
  image-rendering: pixelated;
}
.reveal b {
  display: block;
  font: 600 clamp(48px, 11vw, 170px) / 0.9 var(--f-sans);
  letter-spacing: -0.05em;
  color: var(--fg);
  text-shadow: 0 0 40px rgba(169, 151, 225, 0.5);
}
.rotate {
  position: absolute;
  inset: 0;
  z-index: 12;
  display: none;
  place-items: center;
  padding: 24px;
  background: #050408;
  text-align: center;
  font: 500 11px / 1.5 var(--f-mono);
  letter-spacing: 0.08em;
}
.rotate i {
  display: block;
  width: 26px;
  height: 46px;
  border: 2px solid var(--fg);
  margin: 0 auto;
  animation: rotate 2s steps(1, end) infinite;
}
.rotate b {
  display: block;
  margin: 22px 0 8px;
  font: 600 clamp(26px, 8vw, 40px) / 1.05 var(--f-sans);
  letter-spacing: -0.04em;
}
.rotate span {
  color: var(--fg2);
}
@keyframes rotate {
  0%,
  45% {
    transform: rotate(0);
  }
  50%,
  95% {
    transform: rotate(90deg);
  }
}
@media (orientation: portrait) and (pointer: coarse) {
  .rotate {
    display: grid;
  }
}
@media (prefers-reduced-motion: reduce) {
  .label.shown {
    animation: none;
  }
  .rotate i {
    animation: none;
    transform: rotate(90deg);
  }
}
@media (max-height: 520px) and (orientation: landscape) {
  .tip {
    font-size: 11px;
    padding: 6px 8px;
  }
  .reveal p {
    margin-top: calc(16vh - var(--lift, 0px));
  }
  .reveal b {
    font-size: clamp(32px, 15vh, 64px);
  }
}
@media (max-width: 759px), (max-height: 520px) and (orientation: landscape) {
  .label {
    font-size: 10px;
  }
}
@media (max-height: 330px) and (orientation: landscape) {
  .tip {
    font-size: 10px;
    padding: 5px 7px;
  }
  .reveal b {
    font-size: clamp(28px, 16vh, 52px);
  }
}
</style>

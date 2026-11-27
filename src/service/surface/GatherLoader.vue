<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import { useReducedMotion } from '~/web/components/composables/useReducedMotion';
import '~/web/index/game/gameTokens.css';
import { frameLoop } from '~/web/index/game/frameLoop';
import { drawLoader, type LoaderField, loaderField } from '~/web/index/game/gateLoader';
import { type CanvasOf, contextOf } from '~/web/index/game/kitDither';
import { cssSize, fitView } from '~/web/index/game/view';
import { GATE_FIELD } from '~/web/layouts/sharedElements';
import { type Gathering, loaderMark, loaderOf } from './runShown';

const {
  gathering,
  year,
  handle = undefined,
  leaving = false,
} = defineProps<{
  gathering: Extract<Gathering, { of: number }>;
  year: number;
  handle?: string;
  leaving?: boolean;
}>();

const shown = computed(() => loaderOf(gathering));

const root = useTemplateRef<HTMLElement>('root');
const canvas = useTemplateRef<HTMLCanvasElement>('canvas');
const size = ref({ width: '0px', height: '0px' });
const reduced = useReducedMotion();

const CATCH_UP_PER_SECOND = 4;

let field: LoaderField | undefined;
let resizing: ResizeObserver | undefined;
let t = 0;
let T = 0;
let u = 0;

const canvasOf: CanvasOf = (width, height) =>
  Object.assign(document.createElement('canvas'), { width: Math.max(1, width | 0), height: Math.max(1, height | 0) });

const fitField = () => {
  const element = root.value;
  const target = canvas.value;
  if (!element || !target) return;
  const view = fitView(element);
  if (field?.W === view.W && field.H === view.H) return;
  target.width = view.W;
  target.height = view.H;
  size.value = cssSize(view);
  field = loaderField(canvasOf, view.W, view.H);
};

const draw = () => {
  const target = canvas.value;
  if (!target || !field) return;
  const still = reduced.value;
  drawLoader(contextOf(target), field, { t: still ? 1 : t, u: still ? shown.value.u : u, T, still });
};

const loop = frameLoop((dt) => {
  t += dt;
  T += dt;
  u += (shown.value.u - u) * Math.min(1, dt * CATCH_UP_PER_SECOND);
  draw();
});

const redraw = () => {
  fitField();
  if (reduced.value) {
    loop.stop();
    draw();
  } else loop.start();
};

watch([reduced, () => shown.value.u], redraw);

onMounted(() => {
  resizing = new ResizeObserver(redraw);
  if (root.value) resizing.observe(root.value);
  redraw();
});

onUnmounted(() => {
  loop.stop();
  resizing?.disconnect();
});
</script>

<template>
  <div ref="root" :class="['gather-loader game-tokens', { leaving }]">
    <canvas ref="canvas" :style="[size, { viewTransitionName: GATE_FIELD }]" aria-hidden="true" />
    <div class="gword" aria-hidden="true">
      <b :class="{ ready: gathering.kind === 'whole' }"
        ><i class="gchip"><span></span><span></span></i><span>{{ shown.word }}</span></b
      >
    </div>
    <div class="gmeta" aria-hidden="true">
      <span class="gtag">{{ loaderMark(year) }}</span><span v-if="handle" class="gtag">@{{ handle }}</span>
    </div>
    <p class="gl-sr-only" role="status">{{ shown.said }}</p>
  </div>
</template>

<style scoped>
.gather-loader {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  background: #0f0e13;
  color: var(--fg);
  font-family: var(--f-mono);
}
canvas {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  display: block;
  image-rendering: pixelated;
}
.gword {
  position: absolute;
  left: 50%;
  top: 40%;
  transform: translate(-50%, -50%);
  text-align: center;
}
.gword b {
  display: flex;
  align-items: center;
  gap: 0.22em;
  font: 600 clamp(48px, 8vw, 120px) / 1 var(--f-sans);
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.05em;
  white-space: nowrap;
  text-shadow: 0 0 30px rgba(247, 247, 245, 0.22);
}
.gchip {
  position: relative;
  display: inline-block;
  width: 0.44em;
  height: 0.44em;
  margin-right: 0.12em;
  flex: none;
  --gu: 0.44em;
  transform: scaleX(-1);
}
.gchip::before,
.gchip::after {
  content: "";
  position: absolute;
  display: none;
  background: var(--fg);
}
.gchip::before {
  right: 0;
  top: 0;
  width: 0.17em;
  height: 0.17em;
}
.gchip::after {
  left: 0;
  bottom: 0;
  width: 0.26em;
  height: 0.26em;
}
.gchip span {
  position: absolute;
  background: var(--fg);
  animation: blocksRelay 1.5s linear infinite;
}
.gchip span + span {
  animation-delay: -0.75s;
}
.ready .gchip span {
  display: none;
}
.ready .gchip::before,
.ready .gchip::after {
  display: block;
}
.gmeta {
  position: absolute;
  left: 50%;
  top: calc(40% - 15vh - 32px);
  transform: translateX(-50%);
  width: max(46vw, min(88vw, 360px));
  display: flex;
  justify-content: space-between;
  gap: 16px;
  font: 500 10px / 1 var(--f-mono);
  letter-spacing: 0.08em;
  color: var(--fg2);
}
.gtag {
  padding: 3px 5px;
  background: rgba(15, 14, 19, 0.8);
}
@keyframes blocksRelay {
  0% {
    left: 0;
    top: calc(var(--gu) * 0.85);
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 0;
  }
  2% {
    left: 0;
    top: calc(var(--gu) * 0.85);
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 0.1562;
  }
  4% {
    left: 0;
    top: calc(var(--gu) * 0.85);
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 0.5;
  }
  6% {
    left: 0;
    top: calc(var(--gu) * 0.85);
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 0.8438;
  }
  8% {
    left: 0;
    top: calc(var(--gu) * 0.85);
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 1;
  }
  16.5% {
    left: 0;
    top: calc(var(--gu) * 0.7406);
    width: calc(var(--gu) * 0.2594);
    height: calc(var(--gu) * 0.2594);
    opacity: 1;
  }
  25% {
    left: 0;
    top: calc(var(--gu) * 0.5);
    width: calc(var(--gu) * 0.5);
    height: calc(var(--gu) * 0.5);
    opacity: 1;
  }
  33.5% {
    left: 0;
    top: calc(var(--gu) * 0.2594);
    width: calc(var(--gu) * 0.7406);
    height: calc(var(--gu) * 0.7406);
    opacity: 1;
  }
  42% {
    left: 0;
    top: calc(var(--gu) * 0.15);
    width: calc(var(--gu) * 0.85);
    height: calc(var(--gu) * 0.85);
    opacity: 1;
  }
  46% {
    left: calc(var(--gu) * 0.0234);
    top: calc(var(--gu) * 0.1266);
    width: calc(var(--gu) * 0.85);
    height: calc(var(--gu) * 0.85);
    opacity: 1;
  }
  50% {
    left: calc(var(--gu) * 0.075);
    top: calc(var(--gu) * 0.075);
    width: calc(var(--gu) * 0.85);
    height: calc(var(--gu) * 0.85);
    opacity: 1;
  }
  54% {
    left: calc(var(--gu) * 0.1266);
    top: calc(var(--gu) * 0.0234);
    width: calc(var(--gu) * 0.85);
    height: calc(var(--gu) * 0.85);
    opacity: 1;
  }
  58% {
    left: calc(var(--gu) * 0.15);
    top: 0;
    width: calc(var(--gu) * 0.85);
    height: calc(var(--gu) * 0.85);
    opacity: 1;
  }
  66.5% {
    left: calc(var(--gu) * 0.2594);
    top: 0;
    width: calc(var(--gu) * 0.7406);
    height: calc(var(--gu) * 0.7406);
    opacity: 1;
  }
  75% {
    left: calc(var(--gu) * 0.5);
    top: 0;
    width: calc(var(--gu) * 0.5);
    height: calc(var(--gu) * 0.5);
    opacity: 1;
  }
  83.5% {
    left: calc(var(--gu) * 0.7406);
    top: 0;
    width: calc(var(--gu) * 0.2594);
    height: calc(var(--gu) * 0.2594);
    opacity: 1;
  }
  92% {
    left: calc(var(--gu) * 0.85);
    top: 0;
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 1;
  }
  94% {
    left: calc(var(--gu) * 0.85);
    top: 0;
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 0.8438;
  }
  96% {
    left: calc(var(--gu) * 0.85);
    top: 0;
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 0.5;
  }
  98% {
    left: calc(var(--gu) * 0.85);
    top: 0;
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 0.1562;
  }
  100% {
    left: 0;
    top: calc(var(--gu) * 0.85);
    width: calc(var(--gu) * 0.15);
    height: calc(var(--gu) * 0.15);
    opacity: 0;
  }
}
@keyframes arrive {
  from {
    visibility: hidden;
  }
}
@keyframes unline {
  from {
    opacity: 1;
  }
  50% {
    opacity: 1;
    transform: scaleX(0.4);
  }
}
@keyframes hairline {
  25% {
    opacity: 1;
    transform: scaleX(0.12);
  }
  50% {
    opacity: 1;
    transform: scaleX(0.55);
  }
  75% {
    opacity: 1;
    transform: none;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .gchip {
    animation: arrive 0.01s steps(1, end) 0.35s both;
  }
  .gword::after {
    content: "";
    position: absolute;
    inset: auto 0 -0.08em;
    height: 1px;
    background: var(--fg);
    transform-origin: left;
    opacity: 0;
    animation: hairline 0.35s steps(1, end) 0.35s both;
  }
  .gword b > span {
    animation: arrive 0.01s steps(1, end) 0.63s both;
  }
  .gtag {
    animation: arrive 0.01s steps(1, end) 0.7s both;
  }
  .gtag + .gtag {
    animation-delay: 0.77s;
  }
  .leaving .gword::after {
    animation: unline 0.21s steps(1, end) 0.05s;
  }
  .leaving .gword b,
  .leaving .gmeta {
    visibility: hidden;
  }
}
@media (max-height: 520px) and (orientation: landscape) {
  .gword b {
    font-size: clamp(32px, 15vh, 64px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .gchip span {
    display: none;
  }
  .gchip::before,
  .gchip::after {
    display: block;
  }
}
</style>

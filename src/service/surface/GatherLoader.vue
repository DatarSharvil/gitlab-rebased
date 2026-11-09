<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import { useReducedMotion } from '~/web/components/composables/useReducedMotion';
import '~/web/index/game/gameTokens.css';
import { frameLoop } from '~/web/index/game/frameLoop';
import { drawLoader, type LoaderField, loaderField } from '~/web/index/game/gateLoader';
import { type CanvasOf, contextOf } from '~/web/index/game/kitDither';
import { cssSize, viewOf } from '~/web/index/game/view';
import { type Gathering, loaderOf } from './runShown';

const { gathering } = defineProps<{ gathering: Extract<Gathering, { of: number }> }>();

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

const hex = (index: number) => `0x${String(index).padStart(4, '0')}`;

const fitField = () => {
  const element = root.value;
  const target = canvas.value;
  if (!element || !target) return;
  const view = viewOf(element.clientWidth, element.clientHeight);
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
  <div class="gather-loader game-tokens gl-mt-7">
    <div ref="root" class="field" aria-hidden="true">
      <canvas ref="canvas" :style="size" />
      <b :class="['gword', { ready: gathering.kind === 'whole' }]"
        ><i class="gchip"><span></span><span></span></i><span>{{ shown.word }}</span></b
      >
      <ol class="glog">
        <li v-for="(line, index) in shown.lines" :key="line.label" :class="line.done ? 'ok' : 'run'">
          <b>{{ hex(index) }}</b><span>{{ line.label }}</span><em>{{ line.value }}</em
          ><i
            ><template v-if="line.done">OK</template
            ><s v-else class="gspin"><span></span><span></span><span></span><span></span></s></i
          >
        </li>
      </ol>
    </div>
    <p class="gl-sr-only" role="status">{{ shown.said }}</p>
  </div>
</template>

<style scoped>
.field {
  position: relative;
  height: 288px;
  overflow: hidden;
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
  top: 38%;
  transform: translate(-50%, -50%);
  display: flex;
  align-items: center;
  gap: 0.22em;
  font: 600 48px / 1 var(--f-sans);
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
.glog {
  position: absolute;
  left: 50%;
  top: calc(49.5% + 28px);
  transform: translateX(-50%);
  width: min(88%, 360px);
  margin: 0;
  padding: 0;
  list-style: none;
  font: 500 12px / 1.9 var(--f-mono);
}
.glog li {
  display: grid;
  grid-template-columns: auto 1fr auto auto;
  gap: 12px;
  color: var(--fg);
  font-variant-numeric: tabular-nums;
}
.glog li b {
  font-weight: 500;
  color: var(--fg3);
}
.glog li em {
  font-style: normal;
  text-align: right;
}
.glog li > i {
  font-style: normal;
  color: var(--acc);
  min-width: 2ch;
}
.glog li.ok {
  color: var(--fg2);
}
.glog li.ok em {
  color: var(--fg);
}
.glog li.ok > i {
  color: var(--mint, #84d4b6);
}
.gspin {
  display: inline-grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  width: 9px;
  height: 9px;
  vertical-align: -1px;
  text-decoration: none;
  color: var(--acc);
}
.gspin span {
  background: currentColor;
  animation: gspinf 0.8s steps(1) infinite;
}
.gspin span:nth-child(2) {
  animation-delay: -0.6s;
}
.gspin span:nth-child(4) {
  animation-delay: -0.4s;
}
.gspin span:nth-child(3) {
  animation-delay: -0.2s;
}
@keyframes gspinf {
  0% {
    opacity: 1;
  }
  25% {
    opacity: 0;
  }
  100% {
    opacity: 0;
  }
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
@media (max-width: 759px) {
  .gword {
    font-size: 40px;
  }
  .glog {
    font-size: 11px;
  }
  .glog li {
    gap: 9px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .gspin span {
    animation: none;
  }
  .gchip span {
    display: none;
  }
  .gchip::before,
  .gchip::after {
    display: block;
  }
}
</style>

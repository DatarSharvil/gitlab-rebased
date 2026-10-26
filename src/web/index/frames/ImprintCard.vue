<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import { useReducedMotion } from '../../components/composables/useReducedMotion';
import RebasedAvatar from '../../components/rebased/RebasedAvatar.vue';
import RebasedButton from '../../components/rebased/RebasedButton.vue';
import { SHIMMER_START, shimmerWave } from '../imprint';
import { CARD_EDGE, CARD_GROUND, TANUKI_INK } from '../palette';
import { clamp } from '../stage';
import { paintCard } from './cardCanvas';
import { CARD_SIZE, type CardArt, cardLabel, TANUKI, TANUKI_PATH, TANUKI_VIEW } from './cardScene';
import type { CardFace } from './yourCardFrame';

const { art, face, year, avatarUrl } = defineProps<{
  art: CardArt;
  face: CardFace;
  year: string;
  avatarUrl: string | null;
}>();

const TILT_DEGREES = 9;
const SEEN_AT = 0.35;
const LONG_HANDLE = 22;
const SHIMMER_MS = 4400;

const percent = (units: number) => `${(100 * units) / CARD_SIZE}%`;
const tanuki = {
  right: percent(CARD_SIZE - TANUKI.x - TANUKI.width),
  top: percent(TANUKI.y),
  width: percent(TANUKI.width),
};

const canvas = useTemplateRef<HTMLCanvasElement>('canvas');
const reduced = useReducedMotion();
const tilt = ref('');
let playing = 0;
let started = false;

const paint = (wave?: number, time = 0) => {
  const context = canvas.value?.getContext('2d');
  if (context) paintCard(context, CARD_SIZE, art, wave, time);
};

const replay = () => {
  cancelAnimationFrame(playing);
  if (reduced.value) return paint();
  const start = performance.now();
  const step = (now: number) => {
    const played = clamp((now - start) / SHIMMER_MS);
    if (played < 1) {
      paint(shimmerWave(played), (now - start) / 1000);
      playing = requestAnimationFrame(step);
    } else paint();
  };
  playing = requestAnimationFrame(step);
};

const lean = (event: PointerEvent) => {
  if (reduced.value || event.pointerType === 'touch') return;
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const across = (event.clientX - box.left) / box.width - 0.5;
  const down = (event.clientY - box.top) / box.height - 0.5;
  tilt.value = `rotateY(${across * TILT_DEGREES}deg) rotateX(${-down * TILT_DEGREES}deg)`;
};

watch(
  () => art,
  () => (started ? replay() : paint(SHIMMER_START)),
);
watch(reduced, (now) => {
  if (now) tilt.value = '';
});

let seeing: IntersectionObserver | undefined;

onMounted(() => {
  paint(reduced.value ? undefined : SHIMMER_START);
  seeing = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting || started) return;
      started = true;
      seeing?.disconnect();
      replay();
    },
    { threshold: SEEN_AT },
  );
  if (canvas.value) seeing.observe(canvas.value);
});

onUnmounted(() => {
  cancelAnimationFrame(playing);
  seeing?.disconnect();
});

defineExpose({ canvas, replay });
</script>

<template>
  <div class="gl-w-full max-w-[440px] perspective-[1000px]">
    <article
      class="imprint-card rounded-[6px] gl-p-4 text-(--ink) transform-3d gl-transition-transform motion-reduce:gl-transition-none"
      aria-label="Your imprint card"
      :style="{ transform: tilt, '--accent': art.look.accent }"
      @pointermove="lean"
      @pointerleave="tilt = ''"
    >
      <div class="gl-relative">
        <canvas
          ref="canvas"
          class="gl-h-auto gl-w-full aspect-square"
          :width="CARD_SIZE"
          :height="CARD_SIZE"
          role="img"
          :aria-label="art.label"
        />
        <span
          class="gl-absolute gl-bottom-4 gl-left-4 gl-px-2-5 gl-py-2 gl-font-monospace text-[11px] gl-leading-1 tracking-[.04em]"
          :style="{ color: art.look.label, background: art.look.labelGround }"
          aria-hidden="true"
          >{{
            cardLabel(year)
          }}</span
        >
        <svg
          class="gl-absolute gl-h-auto"
          :style="tanuki"
          :viewBox="`${TANUKI_VIEW.x} ${TANUKI_VIEW.y} ${TANUKI_VIEW.width} ${TANUKI_VIEW.height}`"
          aria-hidden="true"
        >
          <path :fill="TANUKI_INK" :d="TANUKI_PATH" />
        </svg>
        <RebasedButton category="tertiary" class="gl-absolute gl-inset-0" @click="replay">
          <span class="gl-sr-only">Replay the shimmer on your card</span>
        </RebasedButton>
      </div>
      <div class="gl-px-2-5 gl-pb-2-5 gl-pt-5">
        <p
          :class="[
            'gl-flex gl-min-w-0 gl-items-center gl-gap-4 gl-font-semibold tracking-[-.02em] gl-wrap-anywhere',
            face.handle.length > LONG_HANDLE ? 'gl-text-500-fixed' : 'gl-text-700-fixed',
          ]"
        >
          <RebasedAvatar :entity-name="face.handle.slice(1)" :src="avatarUrl" :size="24" />
          {{ face.handle }}
        </p>
        <p
          v-if="face.role"
          class="gl-mt-2-5 gl-flex gl-flex-wrap gl-items-baseline gl-justify-between gl-gap-x-4 gl-gap-y-3 gl-font-monospace"
        >
          <span class="gl-text-sm tracking-[.08em] text-(--accent) forced-colors:text-[CanvasText]">{{
            face.role
          }}</span>
          <span v-if="face.tagline" class="gl-text-xs tracking-[.06em] opacity-[.92]">★ {{ face.tagline }}</span>
        </p>
        <dl v-if="face.stats.length" class="gl-mt-5 gl-grid gl-grid-cols-3 gl-gap-x-4 gl-gap-y-5">
          <div v-for="stat in face.stats" :key="stat.id" class="gl-flex gl-flex-col-reverse gl-justify-end">
            <dt class="gl-mt-2 gl-text-xs leading-[1.3] text-(--mute)">{{ stat.label }}</dt>
            <dd class="gl-text-600-fixed gl-font-semibold leading-[1.1] tracking-[-.02em] gl-tabular-nums">
              {{ stat.value
              }}<small v-if="stat.unit" class="gl-text-sm gl-font-normal gl-tracking-normal text-(--mute)">
                {{ stat.unit }}</small
              >
            </dd>
          </div>
        </dl>
        <p v-if="face.since" class="gl-mt-5 gl-font-monospace gl-text-xs leading-[1.5] tracking-[.06em] text-(--mute)">
          {{ face.since }}
        </p>
      </div>
    </article>
  </div>
</template>

<style scoped>
.imprint-card {
  border: 1px solid v-bind(CARD_EDGE);
  background: v-bind(CARD_GROUND);
  box-shadow: 0 30px 80px rgb(0 0 0 / 0.5);
}

@media (forced-colors: active) {
  .imprint-card {
    border-color: CanvasText;
  }
}
</style>

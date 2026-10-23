<script lang="ts">
export const FRAME_GRID =
  'gl-dark-scope gl-grid gl-h-full gl-grid-cols-1 gl-content-center gl-items-center gl-gap-y-5 gl-px-6 gl-pt-10 bg-(--bg) text-(--ink) gl-antialiased [color-scheme:dark] md:gl-grid-cols-12 md:gl-gap-x-6 md:gl-px-12 md:gl-py-13';
export const FRAME_TEXT = 'gl-w-full gl-min-w-0 md:gl-row-start-1 md:max-w-[min(40vw,520px)]';
export const FRAME_HEADLINE =
  'mb-[.4em] ml-[-.03em] gl-font-semibold leading-[.98] tracking-[-.04em] gl-text-balance text-[clamp(32px,9.4vw,52px)] md:text-[clamp(38px,5.4vw,84px)]';
export const FRAME_BODY = 'max-w-[30ch] gl-text-size-h2 leading-[1.42] text-(--mute) md:text-[clamp(20px,1.95vw,27px)]';
</script>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useReducedMotion } from '../../components/composables/useReducedMotion';
import { FACT_MARK, FOIL } from '../palette';
import type { StageSide } from '../stage';
import { type FrameCopyText, shownCopy } from './frameCopy';
import { copyPresence, foilPlays } from './frameProgress';

const { copy, progress, side = 'right' } = defineProps<{ copy: FrameCopyText; progress: number; side?: StageSide }>();

const reducedMotion = useReducedMotion();
const shown = computed(() => shownCopy(copy));
const body = computed(() => shown.value.body.flatMap((clause, index) => (index ? [' ', ...clause] : clause)));
const presence = computed(() => copyPresence(progress, reducedMotion.value));
const playing = ref(false);

watch(
  presence,
  (now) => {
    playing.value = foilPlays(playing.value, now);
  },
  { immediate: true },
);

const COLUMNS = {
  right: 'md:gl-col-start-1 md:gl-col-end-7',
  left: 'md:gl-col-start-8 md:gl-col-end-13',
} satisfies Record<StageSide, string>;
</script>

<template>
  <div
    :class="[FRAME_GRID, 'pb-[calc(7rem_+_min(100%_-_3rem,_28vh))]']"
    :style="{ '--foil': FOIL, '--fact-mark': FACT_MARK }"
  >
    <div :class="[FRAME_TEXT, COLUMNS[side]]" :style="{ opacity: presence }">
      <h2 :class="FRAME_HEADLINE">{{ shown.headline }}</h2>
      <p v-if="body.length" :class="FRAME_BODY">
        <template v-for="(phrase, index) in body" :key="index">
          <template v-if="typeof phrase === 'string'">{{ phrase }}</template>
          <span
            v-else
            :class="[
              'gl-font-bold gl-tabular-nums text-(--ink)',
              {
                'frame-copy-key gl-font-monospace': phrase.key,
                'animate-foil': phrase.key && playing && !reducedMotion,
              },
            ]"
            >{{ phrase.text }}</span
          >
        </template>
      </p>
      <slot />
      <p
        v-if="shown.fact"
        class="frame-copy-fact gl-mt-5 gl-flex max-w-[38ch] gl-items-start gl-gap-4 gl-text-200 leading-[1.55] md:mt-[28px] md:gl-text-300"
      >
        {{ shown.fact }}
      </p>
      <dl
        v-if="shown.caption.length"
        class="mt-[14px] gl-flex gl-flex-wrap gap-x-[22px] gap-y-[6px] gl-font-monospace gl-text-sm text-(--mute) md:mt-[30px]"
      >
        <div v-for="[key, value] in shown.caption" :key="key" class="gl-flex gap-[1ch]">
          <dt>{{ key }}</dt>
          <dd class="text-(--ink)">{{ value }}</dd>
        </div>
      </dl>
    </div>
  </div>
</template>

<style scoped>
.frame-copy-key {
  font-weight: 700;
  letter-spacing: -0.03em;
  background: var(--foil) 0 0 / 320% 100%;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  filter: drop-shadow(0 0 12px rgb(255 255 255 / 0.22));
}

.frame-copy-fact::before {
  content: '';
  flex: none;
  width: 14px;
  height: 14px;
  margin-top: 0.28em;
  border-radius: 2px;
  background: var(--fact-mark);
}

@media (forced-colors: active) {
  .frame-copy-key {
    background: none;
    -webkit-text-fill-color: currentColor;
    filter: none;
  }

  .frame-copy-fact::before {
    forced-color-adjust: none;
    background: CanvasText;
  }
}
</style>

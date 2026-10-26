<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useReducedMotion } from '../../components/composables/useReducedMotion';
import type { StageSide } from '../stage';
import FrameShell from './FrameShell.vue';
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
</script>

<template>
  <FrameShell :side="side" class="pb-[calc(7rem_+_min(100%_-_3rem,_28vh))]">
    <div :style="{ opacity: presence }">
      <h2 class="frame-headline">{{ shown.headline }}</h2>
      <p v-if="body.length" class="frame-body max-w-[30ch] text-(--mute)">
        <template v-for="(phrase, index) in body" :key="index">
          <template v-if="typeof phrase === 'string'">{{ phrase }}</template>
          <span
            v-else
            :class="[
              'gl-tabular-nums text-(--ink)',
              phrase.key ? 'foil gl-font-monospace' : 'gl-font-bold',
              { 'animate-foil': phrase.key && playing && !reducedMotion },
            ]"
            >{{
              phrase.text
            }}</span
          >
        </template>
      </p>
      <slot />
      <p
        v-if="shown.fact"
        class="fact-mark gl-mt-5 gl-flex max-w-[38ch] gl-items-start gl-gap-4 gl-text-200 leading-[1.55] md:gl-mt-7 md:gl-text-300"
      >
        {{ shown.fact }}
      </p>
      <dl
        v-if="shown.caption.length"
        class="gl-mt-5 gl-flex gl-flex-wrap gl-gap-x-6 gl-gap-y-2-5 gl-font-monospace gl-text-sm text-(--mute) md:gl-mt-7"
      >
        <div v-for="[ key, value ] in shown.caption" :key="key" class="gl-flex gl-gap-3">
          <dt>{{ key }}</dt>
          <dd class="text-(--ink)">{{ value }}</dd>
        </div>
      </dl>
    </div>
  </FrameShell>
</template>

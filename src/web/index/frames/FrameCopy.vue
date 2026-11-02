<script setup lang="ts">
import { computed } from 'vue';
import { useReducedMotion } from '../../components/composables/useReducedMotion';
import type { StageSide } from '../stage';
import FrameShell from './FrameShell.vue';
import { type FrameCopyText, shownCopy, spoken } from './frameCopy';
import { copyPresence } from './frameProgress';
import PartEyebrow from './PartEyebrow.vue';

const {
  copy,
  progress,
  side = 'right',
  eyebrow = undefined,
} = defineProps<{ copy: FrameCopyText; progress: number; side?: StageSide; eyebrow?: string }>();

const reducedMotion = useReducedMotion();
const shown = computed(() => shownCopy(copy));
const body = computed(() => shown.value.body.flatMap((clause, index) => (index ? [' ', ...clause] : clause)));
const presence = computed(() => copyPresence(progress, reducedMotion.value));
</script>

<template>
  <FrameShell :side="side" pinned class="md:pb-[calc(7rem_+_min(100%_-_3rem,_28vh))]">
    <PartEyebrow v-if="eyebrow" :text="eyebrow" :style="{ opacity: presence }" />
    <div :style="{ opacity: presence }">
      <h2 class="frame-headline" :aria-label="spoken(shown.headline)">
        <template v-for="(phrase, index) in shown.headline" :key="index">
          <template v-if="typeof phrase === 'string'">{{ phrase }}</template>
          <span v-else-if="phrase.dim" class="gl-block text-(--mute)">{{ phrase.text }}</span>
          <span v-else :class="['gl-tabular-nums', phrase.key ? 'text-(--orange)' : 'text-(--ink)']">{{
            phrase.text
          }}</span>
        </template>
      </h2>
      <p v-if="body.length" class="frame-body max-w-[36ch] text-(--mute)">
        <template v-for="(phrase, index) in body" :key="index">
          <template v-if="typeof phrase === 'string'">{{ phrase }}</template>
          <span v-else class="gl-font-semibold gl-tabular-nums text-(--ink)">{{ phrase.text }}</span>
        </template>
      </p>
      <slot />
    </div>
  </FrameShell>
</template>

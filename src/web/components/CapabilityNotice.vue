<script setup lang="ts">
import { computed } from 'vue';
import { CAPABILITY_LABELS, type Capability } from '~/shared/capabilities';

interface Props {
  capability: Capability;
  layout?: 'block' | 'inline';
  tone?: 'muted' | 'inverse';
}

const props = withDefaults(defineProps<Props>(), { layout: 'block', tone: 'muted' });

// Names no cause on purpose: the instance and the token withhold different things, so naming either is half wrong.
const detail = computed(() => `This report does not include ${CAPABILITY_LABELS[props.capability]}.`);

const TONES = {
  muted: { lead: 'text-neutral-500 dark:text-neutral-400', detail: 'text-neutral-400 dark:text-neutral-500' },
  inverse: { lead: 'text-white/80', detail: 'text-white/60' },
} as const;

const tones = computed(() => TONES[props.tone]);
</script>

<template>
  <div
    v-if="layout === 'block'"
    class="flex h-full w-full flex-col items-center justify-center gap-1 px-4 py-8 text-center"
  >
    <span :class="['text-sm font-medium', tones.lead]">Not available in this report</span>
    <span :class="['text-xs', tones.detail]">{{ detail }}</span>
  </div>
  <span v-else :title="detail" :class="['text-sm font-normal', tones.lead]">Not available in this report</span>
</template>

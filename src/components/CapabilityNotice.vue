<script setup lang="ts">
import { computed } from 'vue';
import { CAPABILITY_LABELS, type Capability } from '../shared/capabilities';

interface Props {
  capability: Capability;
  /** `block` fills the box a chart would have occupied; `inline` stands in for a single figure. */
  layout?: 'block' | 'inline';
  /** `inverse` for the story slides, which are light text on a colour wash. */
  tone?: 'muted' | 'inverse';
}

const props = withDefaults(defineProps<Props>(), { layout: 'block', tone: 'muted' });

// Taking the capability rather than a message is what keeps the wording the same everywhere:
// there is no per-chart copy to write, and the page names the capability the way the job log did.
//
// It names no cause, and that is load-bearing rather than vague: the instance withholds epics,
// weight and blocking relationships, while the token withholds diff statistics, and two people
// on one instance can get different answers. A sentence naming either one is false half the time.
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

<script setup lang="ts">
import { computed } from 'vue';
import { CAPABILITY_LABELS, type Capability } from '~/shared/capabilities';

interface Props {
  capability: Capability;
  layout?: 'block' | 'inline';
}

const props = withDefaults(defineProps<Props>(), { layout: 'block' });

const detail = computed(() => `This report does not include ${CAPABILITY_LABELS[props.capability]}.`);
</script>

<template>
  <div
    v-if="layout === 'block'"
    class="gl-flex gl-h-full gl-w-full gl-flex-col gl-items-center gl-justify-center gl-gap-2 gl-px-5 gl-py-7 gl-text-center"
  >
    <span class="gl-text-base gl-leading-20 gl-font-semibold gl-text-subtle">Not available in this report</span>
    <span class="gl-text-sm gl-leading-16 gl-text-subtle">{{ detail }}</span>
  </div>
  <span v-else :title="detail" class="gl-text-base gl-leading-20 gl-font-normal gl-text-subtle"
    >Not available in this report</span
  >
</template>

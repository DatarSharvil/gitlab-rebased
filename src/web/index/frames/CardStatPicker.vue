<script setup lang="ts">
import { computed } from 'vue';
import RebasedButton from '~/web/components/rebased/RebasedButton.vue';
import { pickCount } from './cardStatPick';
import type { CardStat, CardStatId } from './yourCardFrame';

const props = defineProps<{ offered: CardStat[]; picked: CardStatId[] }>();
const emit = defineEmits<{ toggle: [id: CardStatId] }>();

const count = computed(() => pickCount(props.offered, props.picked));
</script>

<template>
  <fieldset class="gl-mt-5 gl-min-w-0 text-(--mute)">
    <legend class="gl-mb-3 gl-flex gl-w-full gl-flex-wrap gl-justify-between gl-gap-3 gl-text-sm">
      <span>Choose the stats you want on your card</span>
      <span class="gl-font-monospace">{{ count }}</span>
    </legend>
    <div class="gl-flex gl-flex-wrap gl-gap-3">
      <RebasedButton
        v-for="stat in offered"
        :key="stat.id"
        size="small"
        :selected="picked.includes(stat.id)"
        :aria-pressed="String(picked.includes(stat.id))"
        @click="emit('toggle', stat.id)"
      >
        <b>{{ stat.value }}{{ stat.unit ? ` ${stat.unit}` : '' }}</b>
        {{ stat.label }}
      </RebasedButton>
    </div>
  </fieldset>
</template>

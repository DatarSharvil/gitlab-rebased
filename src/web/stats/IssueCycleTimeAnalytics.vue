<script setup lang="ts">
import { computed, ref } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import RebasedBadge from '../components/rebased/RebasedBadge.vue';
import type { BucketPair } from '../projections/population';
import CycleTimePanel from './CycleTimePanel.vue';
import {
  type CycleTimeChrome,
  type CycleTimeEpics,
  type CycleTimeIssues,
  type CycleTimeItem,
  itemCycleTimePoints,
} from './cycleTime';

const props = defineProps<{
  issues: CycleTimeIssues;
  epics: CycleTimeEpics;
  capabilities: RunCapabilities;
}>();

const KINDS = [
  { value: 'issues', text: 'Issues' },
  { value: 'epics', text: 'Epics' },
] as const;

const CHROME: CycleTimeChrome = {
  palette: ({ hue }) => [hue.blue, hue.green],
  dateAxisName: 'Closed date',
  individualSeriesName: 'Individual items',
};

const kind = ref<'issues' | 'epics'>('issues');

// Inference cannot see through the union of the two families into a bucket pair, so these are named.
const family = computed<
  BucketPair<Extract<CycleTimeItem, { private: false }>, Extract<CycleTimeItem, { private: true }>>
>(() => (kind.value === 'issues' ? props.issues : props.epics));
</script>

<template>
  <CycleTimePanel
    v-model:kind="kind"
    :kinds="KINDS"
    :family="family"
    :points-of="itemCycleTimePoints"
    :chrome="CHROME"
    noun="Item"
    ended-label="Closed"
    :unavailable="kind === 'epics' && !capabilities.epics ? 'epics' : null"
  >
    <template #title> {{ kind === 'issues' ? 'Issue' : 'Epic' }} cycle time </template>

    <template #facts="{ metadata }">
      <div v-if="metadata.weight !== undefined && metadata.weight !== null">
        <div class="gl-text-subtle">Weight</div>
        <div class="gl-text-default">{{ metadata.weight }}</div>
      </div>

      <div v-if="capabilities.epics && metadata.hasEpic !== undefined">
        <div class="gl-text-subtle">Epic</div>
        <div class="gl-text-default">{{ metadata.hasEpic ? 'Yes' : 'No' }}</div>
      </div>
    </template>

    <template #chips="{ metadata }">
      <RebasedBadge v-if="metadata.weight">Weight: {{ metadata.weight }}</RebasedBadge>
    </template>
  </CycleTimePanel>
</template>

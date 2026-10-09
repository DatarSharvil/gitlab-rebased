<script setup lang="ts">
import { computed, ref } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import UserTitle from '../components/UserTitle.vue';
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
  instanceUrl: string;
  currentUser: string;
  issues: CycleTimeIssues;
  epics: CycleTimeEpics;
  capabilities: RunCapabilities;
}>();

const KINDS = [
  { value: 'issues', label: 'Issues' },
  { value: 'epics', label: 'Epics' },
] as const;

const CHROME: CycleTimeChrome = {
  palette: ['#3B82F6', '#10B981'],
  dateAxisName: 'Closed Date',
  individualSeriesName: 'Individual Items',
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
    <template #title>
      <UserTitle
        :title="`${kind === 'issues' ? 'Issue' : 'Epic'} Cycle Time`"
        :current-user="currentUser"
        :instance-url="instanceUrl"
      />
    </template>

    <template #facts="{ metadata }">
      <div v-if="metadata.weight !== undefined && metadata.weight !== null">
        <div class="text-neutral-500 dark:text-neutral-400">Weight</div>
        <div class="text-neutral-900 dark:text-neutral-200">{{ metadata.weight }}</div>
      </div>

      <div v-if="capabilities.epics && metadata.hasEpic !== undefined">
        <div class="text-neutral-500 dark:text-neutral-400">Epic</div>
        <div class="text-neutral-900 dark:text-neutral-200">{{ metadata.hasEpic ? 'Yes' : 'No' }}</div>
      </div>
    </template>

    <template #chips="{ metadata }">
      <span
        v-if="metadata.weight"
        class="text-xs px-2 py-1 bg-neutral-200 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 rounded-full"
      >
        Weight: {{ metadata.weight }}
      </span>
    </template>
  </CycleTimePanel>
</template>

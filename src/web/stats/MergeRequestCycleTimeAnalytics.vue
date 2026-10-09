<script setup lang="ts">
import { computed, ref } from 'vue';
import CycleTimePanel from './CycleTimePanel.vue';
import { type CycleTimeChrome, type CycleTimeMergeRequests, mergeRequestCycleTimePoints } from './cycleTime';

const props = defineProps<{
  instanceUrl: string;
  assignedMergeRequests: CycleTimeMergeRequests;
  authoredMergeRequests: CycleTimeMergeRequests;
  reviewedMergeRequests: CycleTimeMergeRequests;
}>();

const KINDS = [
  { value: 'authored', label: 'Authored' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'reviewed', label: 'Reviewed' },
] as const;

const CHROME: CycleTimeChrome = {
  palette: ['#8B5CF6', '#F97316'],
  dateAxisName: 'Merged Date',
  individualSeriesName: 'Individual MRs',
};

const kind = ref<'reviewed' | 'authored' | 'assigned'>('authored');

const family = computed(
  () =>
    ({
      reviewed: props.reviewedMergeRequests,
      authored: props.authoredMergeRequests,
      assigned: props.assignedMergeRequests,
    })[kind.value],
);
</script>

<template>
  <CycleTimePanel
    v-model:kind="kind"
    :kinds="KINDS"
    :family="family"
    :points-of="mergeRequestCycleTimePoints"
    :chrome="CHROME"
    noun="Merge Request"
    ended-label="Merged"
  >
    <template #title>
      <h2 class="text-2xl font-bold text-neutral-900 dark:text-white">Merge Request Cycle Time Analysis</h2>
    </template>

    <template #facts="{ metadata }">
      <div v-if="metadata.authorUsername">
        <div class="text-neutral-500 dark:text-neutral-400">Author</div>
        <div class="text-neutral-900 dark:text-neutral-200">
          <a
            :href="`${instanceUrl}/${metadata.authorUsername}`"
            target="_blank"
            rel="noopener noreferrer"
            class="text-purple-600 hover:text-purple-800 dark:text-purple-400 dark:hover:text-purple-300"
          >
            @{{ metadata.authorUsername }}
          </a>
        </div>
      </div>
    </template>

    <template #below="{ metadata }">
      <div v-if="metadata.labels && metadata.labels.length > 0" class="mt-4">
        <div class="text-neutral-500 dark:text-neutral-400 mb-2">Labels</div>
        <div class="flex flex-wrap gap-2">
          <span
            v-for="label in metadata.labels"
            :key="label"
            class="px-2 py-1 text-xs bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-neutral-200 rounded-full"
          >
            {{ label }}
          </span>
        </div>
      </div>

      <div v-if="metadata.reviewerUsernames && metadata.reviewerUsernames.length > 0" class="mt-4">
        <div class="text-neutral-500 dark:text-neutral-400 mb-2">Reviewers</div>
        <div class="flex flex-wrap gap-2">
          <a
            v-for="username in metadata.reviewerUsernames"
            :key="username"
            :href="`${instanceUrl}/${username}`"
            target="_blank"
            rel="noopener noreferrer"
            class="px-2 py-1 text-xs bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200 rounded-full hover:bg-purple-200 dark:hover:bg-purple-800 transition-colors"
          >
            @{{ username }}
          </a>
        </div>
      </div>
    </template>

    <template #chips="{ metadata }">
      <span
        v-if="metadata.authorUsername"
        class="text-xs px-2 py-1 bg-neutral-200 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 rounded-full"
      >
        @{{ metadata.authorUsername }}
      </span>
    </template>
  </CycleTimePanel>
</template>

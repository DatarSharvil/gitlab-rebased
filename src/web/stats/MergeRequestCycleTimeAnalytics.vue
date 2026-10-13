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
      <h2 class="gl-text-700-fixed gl-leading-32 gl-font-bold gl-text-strong">Merge Request Cycle Time Analysis</h2>
    </template>

    <template #facts="{ metadata }">
      <div v-if="metadata.authorUsername">
        <div class="gl-text-subtle">Author</div>
        <div class="gl-text-default">
          <a
            :href="`${instanceUrl}/${metadata.authorUsername}`"
            target="_blank"
            rel="noopener noreferrer"
            class="gl-text-link"
          >
            @{{ metadata.authorUsername }}
          </a>
        </div>
      </div>
    </template>

    <template #below="{ metadata }">
      <div v-if="metadata.labels && metadata.labels.length > 0" class="gl-mt-5">
        <div class="gl-text-subtle gl-mb-3">Labels</div>
        <div class="gl-flex gl-flex-wrap gl-gap-3">
          <span
            v-for="label in metadata.labels"
            :key="label"
            class="gl-px-3 gl-py-2 gl-text-sm gl-leading-16 gl-bg-strong gl-text-default gl-rounded-full"
          >
            {{ label }}
          </span>
        </div>
      </div>

      <div v-if="metadata.reviewerUsernames && metadata.reviewerUsernames.length > 0" class="gl-mt-5">
        <div class="gl-text-subtle gl-mb-3">Reviewers</div>
        <div class="gl-flex gl-flex-wrap gl-gap-3">
          <a
            v-for="username in metadata.reviewerUsernames"
            :key="username"
            :href="`${instanceUrl}/${username}`"
            target="_blank"
            rel="noopener noreferrer"
            class="gl-px-3 gl-py-2 gl-text-sm gl-leading-16 gl-bg-status-brand gl-text-status-brand gl-rounded-full hover:bg-(--gl-badge-tier-background-color-hover) gl-transition-colors"
          >
            @{{ username }}
          </a>
        </div>
      </div>
    </template>

    <template #chips="{ metadata }">
      <span
        v-if="metadata.authorUsername"
        class="gl-text-sm gl-leading-16 gl-px-3 gl-py-2 gl-bg-status-neutral gl-text-default gl-rounded-full"
      >
        @{{ metadata.authorUsername }}
      </span>
    </template>
  </CycleTimePanel>
</template>

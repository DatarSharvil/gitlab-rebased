<script setup lang="ts">
import type { RunCapabilities } from '~/shared/capabilities';
import RecordList from './RecordList.vue';

interface ListedMergeRequest {
  webUrl: string;
  title: string;
  authorUsername: string;
  mergedAt?: string | null;
  totalLinesAdded: number;
  totalLinesDeleted: number;
}

withDefaults(
  defineProps<{
    title: string;
    instanceUrl: string;
    mergeRequests: ListedMergeRequest[];
    privateMergeRequests?: unknown[];
    capabilities: RunCapabilities;
  }>(),
  { privateMergeRequests: () => [] },
);

const emit = defineEmits<{ toggle: [open: boolean] }>();
</script>

<template>
  <RecordList
    :title="title"
    :instance-url="instanceUrl"
    :records="mergeRequests"
    :withheld="privateMergeRequests.length"
    noun="MR"
    private-noun="private merge request"
    @toggle="(open) => emit('toggle', open)"
  >
    <template #details="{ record: mr }">
      <span>{{ mr.mergedAt ? new Date(mr.mergedAt).toLocaleDateString() : 'Not merged' }}</span>
      <template v-if="capabilities.diffStats">
        <span>•</span>
        <span class="flex items-center gap-1">
          <span class="text-green-600 dark:text-green-400">+{{ mr.totalLinesAdded }}</span>
          <span class="text-red-600 dark:text-red-400">-{{ mr.totalLinesDeleted }}</span>
        </span>
      </template>
    </template>
  </RecordList>
</template>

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
    noun="merge request"
    private-noun="private merge request"
    @toggle="(open) => emit('toggle', open)"
  >
    <template #details="{ record: mr }">
      <span>{{ mr.mergedAt ? new Date(mr.mergedAt).toLocaleDateString() : 'Not merged' }}</span>
      <template v-if="capabilities.diffStats">
        <span>•</span>
        <span class="gl-flex gl-items-center gl-gap-2">
          <span class="gl-text-success">+{{ mr.totalLinesAdded }}</span>
          <span class="gl-text-danger">-{{ mr.totalLinesDeleted }}</span>
        </span>
      </template>
    </template>
  </RecordList>
</template>

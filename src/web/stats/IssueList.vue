<script setup lang="ts">
import RecordList from '../components/RecordList.vue';

interface ListedIssue {
  webUrl: string;
  title: string;
  authorUsername: string;
  createdAt: string;
  commentCount: number;
  weight: number | null;
}

defineProps<{
  title: string;
  instanceUrl: string;
  issues: ListedIssue[];
  privateIssues: unknown[];
}>();
</script>

<template>
  <RecordList
    class="mt-2"
    :title="title"
    :instance-url="instanceUrl"
    :records="issues"
    :withheld="privateIssues.length"
    noun="Issue"
    private-noun="private issue"
  >
    <template #details="{ record: issue }">
      <span>{{ new Date(issue.createdAt).toLocaleDateString() }}</span>
      <span>•</span>
      <span class="flex items-center gap-1">
        {{ issue.commentCount }}
        comments
      </span>
      <span v-if="issue.weight !== null">•</span>
      <span v-if="issue.weight !== null" class="flex items-center gap-1"> Weight: {{ issue.weight }} </span>
    </template>
  </RecordList>
</template>

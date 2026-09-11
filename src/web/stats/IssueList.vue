<template>
  <div class="border border-neutral-200 dark:border-neutral-800 mt-2">
    <details class="group [&_summary::-webkit-details-marker]:hidden" @toggle="handleToggle">
      <summary
        class="flex items-center justify-between p-2 bg-white dark:bg-neutral-900/50 rounded cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-inset transition-all duration-200"
      >
        <div class="flex items-center">
          <span class="font-bold dark:text-white truncate">{{ title }}</span>
          <span class="ml-2 text-neutral-600 dark:text-neutral-400 flex-shrink-0">({{ summaryLabel }})</span>
        </div>
        <svg
          class="w-6 h-6 transition-transform group-open:rotate-180 text-neutral-700 dark:text-white"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
        </svg>
      </summary>
      <div
        class="mt-1 p-2 space-y-4 overflow-hidden transition-[height] duration-300 ease-in-out"
        :class="{ 'h-0': !isOpen, 'h-auto': isOpen }"
      >
        <div
          v-for="issue in issues"
          :key="issue.webUrl"
          class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-md transition-all duration-200"
        >
          <div class="flex flex-col">
            <a
              :href="issue.webUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 hover:underline break-words font-medium"
            >
              {{ issue.title }}
            </a>
            <div class="mt-2 text-sm text-neutral-600 dark:text-neutral-300 flex items-center gap-4">
              <a
                :href="`${instanceUrl}/${issue.authorUsername}`"
                target="_blank"
                rel="noopener noreferrer"
                class="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 hover:underline"
              >
                @{{ issue.authorUsername }}
              </a>
              <span>•</span>
              <span>{{ new Date(issue.createdAt).toLocaleDateString() }}</span>
              <span>•</span>
              <span class="flex items-center gap-1">
                {{ issue.commentCounts.reduce((sum, count) => sum + count.numberOfComments, 0) }}
                comments
              </span>
              <span v-if="issue.weight !== null">•</span>
              <span v-if="issue.weight !== null" class="flex items-center gap-1"> Weight: {{ issue.weight }} </span>
            </div>
          </div>
        </div>
        <div v-if="privateCount" class="p-4 bg-white dark:bg-neutral-800 rounded-lg">
          <span class="text-neutral-600 dark:text-neutral-400">{{ privateLabel }}</span>
        </div>
      </div>
    </details>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { pluralize } from '../components/utils';
import { population } from '../projections/population';

/**
 * The fields a row renders, and no other. Stated as what this reads rather than as the published
 * schema, so a whole issue satisfies it and a caller that has narrowed its records to these
 * satisfies it too — which is what stops a narrowed island re-widening here.
 */
interface ListedIssue {
  webUrl: string;
  title: string;
  authorUsername: string;
  createdAt: string;
  commentCounts: { numberOfComments: number }[];
  weight: number | null;
}

const isOpen = ref(false);
const handleToggle = (e: Event) => {
  const details = e.target as HTMLDetailsElement;
  isOpen.value = details.open;
  emit('toggle', details.open);
};

const emit = defineEmits(['toggle']);

const props = defineProps<{
  title: string;
  instanceUrl: string;
  issues: ListedIssue[];
  // A private issue is counted and never rendered, so no field of one is a reading here.
  privateIssues?: unknown[];
}>();

// The two halves arrive narrowed on the caller's terms; put back together they are a bucket pair.
const records = computed(() => ({ publicIssues: props.issues, privateIssues: props.privateIssues ?? [] }));

const privateCount = computed(() => records.value.privateIssues.length);

// The count names the bucket, not the rows: a record too private to list is still in it.
const summaryLabel = computed(() => pluralize(population(records.value).length, 'Issue'));

// The record's identifier is a GID: not a link, and resolvable only by someone who
// could already read the issue. A count is all there is to show.
const privateLabel = computed(() => pluralize(privateCount.value, 'private issue'));
</script>

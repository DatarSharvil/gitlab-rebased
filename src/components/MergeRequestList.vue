<template>
  <div class="border border-neutral-200 dark:border-neutral-800">
    <details class="group [&_summary::-webkit-details-marker]:hidden" @toggle="handleToggle">
      <summary
        class="flex items-center justify-between p-2 sm:p-3 bg-white dark:bg-neutral-900/50 rounded cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-inset transition-all duration-200"
      >
        <div class="flex items-center min-w-0">
          <span class="font-bold dark:text-white truncate text-sm sm:text-base">{{ title }}</span>
          <span class="ml-2 text-neutral-600 dark:text-neutral-400 flex-shrink-0 text-xs sm:text-sm"
            >({{ summaryLabel }})</span
          >
        </div>
        <svg
          class="w-5 h-5 sm:w-6 sm:h-6 transition-transform group-open:rotate-180 text-neutral-700 dark:text-white flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
        </svg>
      </summary>
      <div
        class="mt-1 p-2 sm:p-3 space-y-3 sm:space-y-4 overflow-hidden transition-[height] duration-300 ease-in-out"
        :class="{ 'h-0': !isOpen, 'h-auto': isOpen }"
      >
        <div
          v-for="mr in mergeRequests"
          :key="mr.webUrl"
          class="p-3 sm:p-4 bg-white dark:bg-neutral-900/50 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-md transition-all duration-200"
        >
          <div class="flex flex-col gap-2 sm:gap-3">
            <a
              :href="mr.webUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="text-sm sm:text-base text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 hover:underline break-words font-medium"
            >
              {{ mr.title }}
            </a>
            <div
              class="flex flex-wrap gap-2 sm:gap-4 text-xs sm:text-sm text-neutral-600 dark:text-neutral-300 items-center"
            >
              <a
                :href="`${instanceUrl}/${mr.authorUsername}`"
                target="_blank"
                rel="noopener noreferrer"
                class="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 hover:underline"
              >
                @{{ mr.authorUsername }}
              </a>
              <span>•</span>
              <span>{{ mr.mergedAt ? new Date(mr.mergedAt).toLocaleDateString() : 'Not merged' }}</span>
              <template v-if="capabilities.diffStats">
                <span>•</span>
                <span class="flex items-center gap-1">
                  <span class="text-green-600 dark:text-green-400">+{{ mr.totalLinesAdded }}</span>
                  <span class="text-red-600 dark:text-red-400">-{{ mr.totalLinesDeleted }}</span>
                </span>
              </template>
            </div>
          </div>
        </div>
        <div v-if="privateCount" class="p-3 sm:p-4 bg-white dark:bg-neutral-800 rounded-lg">
          <span class="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400">{{ privateLabel }}</span>
        </div>
      </div>
    </details>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import type { z } from 'zod';
import type { mergeRequestsSchema } from '../node/merge_request/merge_request_etl';
import type { RunCapabilities } from '../shared/capabilities';
import { population } from '../utils/population';
import { pluralize } from './utils';

/**
 * The fields a row renders, and no other. Stated as what this reads rather than as the published
 * schema, so a whole merge request satisfies it and a caller that has narrowed its records to these
 * satisfies it too — which is what stops a narrowed island re-widening here.
 */
interface ListedMergeRequest {
  webUrl: string;
  title: string;
  authorUsername: string;
  mergedAt?: string | null;
  totalLinesAdded: number;
  totalLinesDeleted: number;
}

type PrivateMergeRequest = z.infer<typeof mergeRequestsSchema>['privateMergeRequests'][number];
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
  mergeRequests: ListedMergeRequest[];
  privateMergeRequests?: PrivateMergeRequest[];
  capabilities: RunCapabilities;
}>();

// The two halves arrive narrowed on the caller's terms; put back together they are a bucket pair.
const records = computed(() => ({
  publicMergeRequests: props.mergeRequests,
  privateMergeRequests: props.privateMergeRequests ?? [],
}));

const privateCount = computed(() => records.value.privateMergeRequests.length);

// The count names the bucket, not the rows: a record too private to list is still in it.
const summaryLabel = computed(() => pluralize(population(records.value).length, 'MR'));

// A redacted record carries aggregates only, so a count is all there is to show.
const privateLabel = computed(() => pluralize(privateCount.value, 'private merge request'));
</script>

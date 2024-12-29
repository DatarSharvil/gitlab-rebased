<template>
  <div class="border border-gray-200 dark:border-gray-700">
    <details class="group [&_summary::-webkit-details-marker]:hidden" @toggle="handleToggle">
      <summary
        class="flex items-center justify-between p-2 bg-gray-100/80 dark:bg-gray-700/50 rounded cursor-pointer hover:bg-gray-200/80 dark:hover:bg-gray-700/70 transition-colors"
      >
        <div class="flex items-center">
          <span class="font-bold dark:text-white truncate">{{ title }}</span>
          <span class="ml-2 text-gray-600 dark:text-gray-400 flex-shrink-0"
            >({{ mergeRequests.length }} MRs)</span
          >
        </div>
        <svg
          class="w-6 h-6 transition-transform group-open:rotate-180 text-gray-700 dark:text-white"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </summary>
      <div class="mt-1 p-2 space-y-4 overflow-hidden transition-[height] duration-300 ease-in-out" :class="{ 'h-0': !isOpen, 'h-auto': isOpen }">
        <div
          v-for="mr in mergeRequests"
          :key="mr.webUrl"
          class="p-4 bg-gray-100/80 dark:bg-gray-700 rounded-lg hover:bg-gray-200/80 dark:hover:bg-gray-600 transition-colors"
        >
          <div class="flex flex-col">
            <a
              :href="mr.webUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 hover:underline break-words font-medium"
            >
              {{ mr.title }}
            </a>
            <div class="mt-2 text-sm text-gray-600 dark:text-gray-300 flex items-center gap-4">
              <a
                :href="`https://gitlab.com/${mr.authorUsername}`"
                target="_blank"
                rel="noopener noreferrer"
                class="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 hover:underline"
              >
                @{{ mr.authorUsername }}
              </a>
              <span>•</span>
              <span>{{ mr.mergedAt ? new Date(mr.mergedAt).toLocaleDateString() : 'Not merged' }}</span>
              <span>•</span>
              <span class="flex items-center gap-1">
                <span class="text-green-600 dark:text-green-400">+{{ mr.totalLinesAdded }}</span>
                <span class="text-red-600 dark:text-red-400">-{{ mr.totalLinesDeleted }}</span>
              </span>
            </div>
          </div>
        </div>
        <div v-if="privateMergeRequests && privateMergeRequests.length > 0">
          <div class="p-4 bg-gray-100/80 dark:bg-gray-700 rounded-lg">
            <span class="text-gray-600 dark:text-gray-400">
              {{ privateMergeRequests.length }} private MRs
            </span>
            <div v-for="mr in privateMergeRequests" :key="mr.mrId" class="mt-2 text-sm text-gray-500 dark:text-gray-400">
              {{ mr.mrId }}
            </div>
          </div>
        </div>
      </div>
    </details>
  </div>
</template>

<script setup lang="ts">
import type { mergeRequestsSchema } from "../node/merge_request/merge_request_etl";
import type { z } from "zod";
import { ref } from 'vue';

type MergeRequest = z.infer<
  typeof mergeRequestsSchema
>["publicMergeRequests"][number];
type PrivateMergeRequest = z.infer<
  typeof mergeRequestsSchema
>["privateMergeRequests"][number];

const isOpen = ref(false);
const handleToggle = (e: Event) => {
  const details = e.target as HTMLDetailsElement;
  isOpen.value = details.open;
  emit('toggle', details.open);
};

const emit = defineEmits(['toggle']);

defineProps<{
  title: string;
  mergeRequests: MergeRequest[];
  privateMergeRequests?: PrivateMergeRequest[];
}>();
</script>

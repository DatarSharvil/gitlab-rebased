<template>
  <div class="border border-neutral-200 dark:border-neutral-800">
    <details class="group [&_summary::-webkit-details-marker]:hidden" @toggle="handleToggle">
      <summary
        class="flex items-center justify-between p-2 sm:p-3 bg-white dark:bg-neutral-900/50 rounded cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-inset transition-all duration-200"
      >
        <div class="flex items-center min-w-0">
          <span class="font-bold dark:text-white truncate text-sm sm:text-base">{{ title }}</span>
          <span class="ml-2 text-neutral-600 dark:text-neutral-400 flex-shrink-0 text-xs sm:text-sm"
            >({{ mergeRequests.length }} MRs)</span
          >
        </div>
        <svg
          class="w-5 h-5 sm:w-6 sm:h-6 transition-transform group-open:rotate-180 text-neutral-700 dark:text-white flex-shrink-0"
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
      <div class="mt-1 p-2 sm:p-3 space-y-3 sm:space-y-4 overflow-hidden transition-[height] duration-300 ease-in-out" :class="{ 'h-0': !isOpen, 'h-auto': isOpen }">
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
            <div class="flex flex-wrap gap-2 sm:gap-4 text-xs sm:text-sm text-neutral-600 dark:text-neutral-300 items-center">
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
          <div class="p-3 sm:p-4 bg-white dark:bg-neutral-800 rounded-lg">
            <span class="text-sm sm:text-base text-neutral-600 dark:text-neutral-400">
              {{ privateMergeRequests.length }} private MRs
            </span>
            <div v-for="mr in privateMergeRequests" :key="mr.mrId" class="mt-2 text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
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
import { ref, onMounted, onUnmounted } from 'vue';

type MergeRequest = z.infer<
  typeof mergeRequestsSchema
>["publicMergeRequests"][number];
type PrivateMergeRequest = z.infer<
  typeof mergeRequestsSchema
>["privateMergeRequests"][number];

const isOpen = ref(false);
const isMobile = ref(window.innerWidth < 640);

onMounted(() => {
  const handleResize = () => {
    isMobile.value = window.innerWidth < 640;
  };

  window.addEventListener('resize', handleResize);
  handleResize(); 

  
  onUnmounted(() => {
    window.removeEventListener('resize', handleResize);
  });
});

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

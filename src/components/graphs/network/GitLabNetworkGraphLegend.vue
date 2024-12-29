<script setup lang="ts">
import { computed } from 'vue';
import { icons as gitlabIcons } from './data';

const icons = gitlabIcons;

interface Props {
  selectedMrTypes: string[];
  showUserCreatedEpics: boolean;
  showUserCreatedIssues: boolean;
}

const props = defineProps<Props>();

const hasActiveFilters = computed(() => {
  return (
    props.selectedMrTypes.length > 0 ||
    props.showUserCreatedEpics ||
    props.showUserCreatedIssues
  );
});
</script>

<template>
  <div class="absolute top-4 right-4 z-40 flex flex-col gap-4">
    <!-- Legend -->
    <div class="bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 p-4">
      <h3 class="text-sm font-semibold text-gray-900 dark:text-white mb-3">Legend</h3>
      <div class="space-y-2">
        <!-- Epic -->
        <div class="flex items-center gap-2">
          <div class="flex items-center gap-2">
            <div class="w-6 h-6 rounded-full bg-purple-500 dark:bg-purple-600 flex items-center justify-center">
              <component :is="icons.epic" class="fill-white" />
            </div>
            <span class="text-sm text-gray-700 dark:text-gray-300">Epic</span>
          </div>
          <span class="text-xs text-gray-500 dark:text-gray-400">(Created by you)</span>
        </div>

        <!-- Issue -->
        <div class="flex items-center gap-2">
          <div class="flex items-center gap-2">
            <div class="w-6 h-6 rounded-full bg-blue-500 dark:bg-blue-600 flex items-center justify-center">
              <component :is="icons.issue" class="fill-white" />
            </div>
            <span class="text-sm text-gray-700 dark:text-gray-300">Issue</span>
          </div>
          <span class="text-xs text-gray-500 dark:text-gray-400">(Created by you)</span>
        </div>

        <!-- Merge Request -->
        <div class="flex items-center gap-2">
          <div class="flex items-center gap-2">
            <div class="w-6 h-6 rounded-full bg-green-500 dark:bg-green-600 flex items-center justify-center">
              <component :is="icons.mr" class="fill-white" />
            </div>
            <span class="text-sm text-gray-700 dark:text-gray-300">Merge Request</span>
          </div>
        </div>
        
        <!-- Related -->
        <div class="flex items-center gap-2">
          <div class="flex items-center">
            <div class="w-6 h-6 rounded-full bg-gray-400 dark:bg-gray-600 flex items-center justify-center">
              <component :is="icons.mr" class="fill-white" />
            </div>
          </div>
          <div class="w-6 h-6 rounded-full bg-gray-400 dark:bg-gray-600 flex items-center justify-center">
            <component :is="icons.issue" class="fill-white" />
          </div>
          <div class="w-6 h-6 rounded-full bg-gray-400 dark:bg-gray-600 flex items-center justify-center">
            <component :is="icons.epic" class="fill-white" />
          </div>
          <span class="text-sm text-gray-500 dark:text-gray-400">Indirectly related</span>
        </div>
      </div>
    </div>

    <!-- Active Filters -->
    <div
      v-if="hasActiveFilters"
      class="bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 p-4"
    >
      <h3 class="text-sm font-semibold text-gray-900 dark:text-white mb-3">
        Active Filters
      </h3>
      <div class="space-y-2">
        <!-- MR Types -->
        <div v-if="selectedMrTypes.length > 0" class="space-y-1">
          <span class="text-xs font-medium text-gray-500 dark:text-gray-400"
            >MR Types</span
          >
          <div class="flex flex-wrap gap-2">
            <span
              v-for="type in selectedMrTypes"
              :key="type"
              class="px-2 py-1 text-xs rounded-full bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200"
            >
              {{ type }}
            </span>
          </div>
        </div>

        <!-- User Created Content -->
        <div
          v-if="showUserCreatedEpics || showUserCreatedIssues"
          class="space-y-1"
        >
          <span class="text-xs font-medium text-gray-500 dark:text-gray-400"
            >User Created Content</span
          >
          <div class="flex flex-wrap gap-2">
            <span
              v-if="showUserCreatedEpics"
              class="px-2 py-1 text-xs rounded-full bg-purple-100 dark:bg-purple-900 text-purple-800 dark:text-purple-200"
            >
              Created Epics Only
            </span>
            <span
              v-if="showUserCreatedIssues"
              class="px-2 py-1 text-xs rounded-full bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200"
            >
              Created Issues Only
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
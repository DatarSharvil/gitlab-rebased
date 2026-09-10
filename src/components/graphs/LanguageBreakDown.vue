<script setup lang="ts">
import { computed, ref } from 'vue';
import type { RunCapabilities } from '../../shared/capabilities';
import { type FileTypeSource, fileTypeTally } from '../../utils/fileTypeTally';
import CapabilityNotice from '../CapabilityNotice.vue';
import UserTitle from '../UserTitle.vue';
import { formatNumber, projectLabels } from '../utils';

// Every figure below sums itemised content, so the page hands over public merge requests alone.
const props = defineProps<{
  publicAssignedMergeRequests: (FileTypeSource & { projectFullPath: string })[];
  publicAuthoredMergeRequests: (FileTypeSource & { projectFullPath: string })[];
  publicReviewedMergeRequests: (FileTypeSource & { projectFullPath: string })[];
  currentUser: string;
  instanceUrl: string;
  capabilities: RunCapabilities;
}>();

const selectedType = ref<'authored' | 'reviewed' | 'assigned'>('authored');
const selectedProject = ref<string>('all');
const showDetails = ref(true);

const currentMergeRequests = computed(() => {
  const byType = {
    assigned: props.publicAssignedMergeRequests,
    reviewed: props.publicReviewedMergeRequests,
    authored: props.publicAuthoredMergeRequests,
  };
  return byType[selectedType.value];
});

const mergeRequests = computed(() => {
  const mrs = currentMergeRequests.value;

  return selectedProject.value === 'all' ? mrs : mrs.filter((mr) => mr.projectFullPath === selectedProject.value);
});

const projectOptions = computed(() => {
  const options = new Set<string>();

  for (const mr of currentMergeRequests.value) {
    options.add(mr.projectFullPath);
  }

  return Array.from(options).sort();
});

const labelFor = computed(() => projectLabels(projectOptions.value));

const fileTypeStats = computed(() => fileTypeTally(mergeRequests.value));
</script>

<template>
  <div class="p-4 sm:p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800">
    <div class="space-y-3 sm:space-y-4">
      <UserTitle title="Top Languages" :current-user="currentUser" :instance-url="instanceUrl" />
      <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" />
      <template v-else>
        <div class="flex flex-col sm:flex-row gap-2 sm:gap-4 sm:items-center">
          <select
            v-model="selectedType"
            class="w-full sm:w-auto sm:max-w-xs bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-md px-3 py-2 text-sm"
          >
            <option value="authored">Authored MRs</option>
            <option value="reviewed">Reviewed MRs</option>
            <option value="assigned">Assigned MRs</option>
          </select>
          <select
            v-model="selectedProject"
            class="w-full sm:w-auto sm:max-w-sm bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-md px-3 py-2 text-sm"
          >
            <option value="all">All Projects</option>
            <option v-for="project in projectOptions" :key="project" :value="project">
              {{ labelFor.get(project) }}
            </option>
          </select>
        </div>
        <div
          v-show="showDetails"
          class="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 sm:gap-3"
        >
          <div
            v-for="stat in fileTypeStats"
            :key="stat.extension"
            class="p-2 sm:p-3 bg-white dark:bg-neutral-900/50 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-md transition-all duration-200"
          >
            <div class="flex items-center gap-2">
              <div class="w-2.5 h-2.5 rounded-full" :style="{ backgroundColor: stat.color }"></div>
              <h4 class="font-medium text-xs sm:text-sm text-neutral-900 dark:text-white">
                {{ stat.language }}
              </h4>
            </div>
            <div class="mt-1 sm:mt-1.5 space-y-0.5 text-xs sm:text-xs">
              <div class="flex justify-between">
                <span class="text-neutral-600 dark:text-neutral-400">Files:</span>
                <span class="font-medium text-neutral-900 dark:text-white">{{ stat.count }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-neutral-600 dark:text-neutral-400">Changes:</span>
                <span class="font-medium text-neutral-900 dark:text-white">
                  {{ formatNumber(stat.additions + stat.deletions) }}
                </span>
              </div>
              <div class="flex justify-between">
                <span class="text-neutral-600 dark:text-neutral-400">Ratio:</span>
                <span class="font-medium text-neutral-900 dark:text-white">
                  {{ ((stat.additions / (stat.additions + stat.deletions || 1)) * 100).toFixed(1) }}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../components/CapabilityNotice.vue';
import UserTitle from '../components/UserTitle.vue';
import { formatNumber } from '../components/utils';
import { type FileTypeSource, fileTypeTally } from './fileTypeTally';
import type { ProjectPathRecord } from './projectFilter';
import RoleProjectFilter from './RoleProjectFilter.vue';
import { useRoleAndProject } from './useRoleAndProject';

const props = defineProps<{
  publicAssignedMergeRequests: (FileTypeSource & ProjectPathRecord)[];
  publicAuthoredMergeRequests: (FileTypeSource & ProjectPathRecord)[];
  publicReviewedMergeRequests: (FileTypeSource & ProjectPathRecord)[];
  currentUser: string;
  instanceUrl: string;
  capabilities: RunCapabilities;
}>();

const { role, project, projectOptions, mergeRequests } = useRoleAndProject(() => ({
  assigned: props.publicAssignedMergeRequests,
  reviewed: props.publicReviewedMergeRequests,
  authored: props.publicAuthoredMergeRequests,
}));

const fileTypeStats = computed(() => fileTypeTally(mergeRequests.value));
</script>

<template>
  <div class="p-4 sm:p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800">
    <div class="space-y-3 sm:space-y-4">
      <UserTitle title="Top Languages" :current-user="currentUser" :instance-url="instanceUrl" />
      <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" />
      <template v-else>
        <div class="flex flex-wrap gap-4 items-center">
          <RoleProjectFilter v-model:role="role" v-model:project="project" :project-options="projectOptions" />
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 sm:gap-3">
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
                  {{ formatNumber(stat.total) }}
                </span>
              </div>
              <div class="flex justify-between">
                <span class="text-neutral-600 dark:text-neutral-400">Ratio:</span>
                <span class="font-medium text-neutral-900 dark:text-white"> {{ stat.additionShare.toFixed(1) }}% </span>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

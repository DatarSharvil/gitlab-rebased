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
  <div class="gl-p-5 sm:gl-p-6 gl-bg-default gl-rounded-xl gl-border-1 gl-border-default">
    <div class="gl-space-y-4 sm:gl-space-y-5">
      <UserTitle title="Top Languages" :current-user="currentUser" :instance-url="instanceUrl" />
      <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" />
      <template v-else>
        <div class="gl-flex gl-flex-wrap gl-gap-5 gl-items-center">
          <RoleProjectFilter v-model:role="role" v-model:project="project" :project-options="projectOptions" />
        </div>
        <div
          class="gl-grid gl-grid-cols-2 sm:gl-grid-cols-2 md:gl-grid-cols-3 lg:gl-grid-cols-4 xl:gl-grid-cols-5 gl-gap-3 sm:gl-gap-4"
        >
          <div
            v-for="stat in fileTypeStats"
            :key="stat.extension"
            class="gl-p-3 sm:gl-p-4 gl-bg-subtle gl-rounded-lg gl-border-1 gl-border-default hover:gl-border-strong hover:gl-shadow-md gl-transition-all gl-duration-medium"
          >
            <div class="gl-flex gl-items-center gl-gap-3">
              <div class="gl-w-3 gl-h-3 gl-rounded-full" :style="{ backgroundColor: stat.color }"></div>
              <h4 class="gl-font-semibold gl-text-sm gl-leading-16 sm:gl-text-base sm:gl-leading-20 gl-text-strong">
                {{ stat.language }}
              </h4>
            </div>
            <div class="gl-mt-2 sm:gl-mt-2-5 gl-space-y-1 gl-text-sm gl-leading-16 sm:gl-text-sm sm:gl-leading-16">
              <div class="gl-flex gl-justify-between">
                <span class="gl-text-subtle">Files:</span>
                <span class="gl-font-semibold gl-text-strong">{{ stat.count }}</span>
              </div>
              <div class="gl-flex gl-justify-between">
                <span class="gl-text-subtle">Changes:</span>
                <span class="gl-font-semibold gl-text-strong">
                  {{ formatNumber(stat.total) }}
                </span>
              </div>
              <div class="gl-flex gl-justify-between">
                <span class="gl-text-subtle">Ratio:</span>
                <span class="gl-font-semibold gl-text-strong"> {{ stat.additionShare.toFixed(1) }}% </span>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

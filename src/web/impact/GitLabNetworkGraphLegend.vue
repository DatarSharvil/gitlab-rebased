<script setup lang="ts">
import { computed } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import { icons } from './data';
import { useOpenOnWide } from './useOpenOnWide';

const props = defineProps<Props>();
const isLegendVisible = useOpenOnWide();

interface Props {
  selectedMrTypes: string[];
  showUserCreatedEpics: boolean;
  showUserCreatedIssues: boolean;
  capabilities: RunCapabilities;
}

const hasActiveFilters = computed(() => {
  return props.selectedMrTypes.length > 0 || props.showUserCreatedEpics || props.showUserCreatedIssues;
});
</script>

<template>
  <div class="gl-fixed gl-top-12 gl-right-5 gl-z-4 gl-flex gl-flex-col gl-gap-5">
    <button
      type="button"
      class="gl-ml-auto gl-bg-default gl-rounded-lg gl-shadow-lg gl-p-3 hover:bg-(--gl-action-neutral-background-color-hover) gl-transition-colors gl-duration-medium"
      :class="{ 'gl-rotate-180': !isLegendVisible }"
      @click="isLegendVisible = !isLegendVisible"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        class="gl-h-6 gl-w-6 gl-text-subtle"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <title>Legend</title>
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
    </button>

    <Transition
      enter-active-class="gl-transition-all gl-duration-[300ms] gl-ease"
      leave-active-class="gl-transition-all gl-duration-[300ms] gl-ease"
      enter-from-class="gl-translate-x-full gl-opacity-0"
      leave-to-class="gl-translate-x-full gl-opacity-0"
    >
      <div
        v-show="isLegendVisible"
        class="gl-flex gl-flex-col gl-gap-5 gl-w-[calc(100vw-2rem)] sm:gl-w-auto gl-max-w-48"
      >
        <div class="gl-bg-default gl-rounded-xl gl-shadow-lg gl-border-1 gl-border-default gl-p-5 gl-overflow-x-auto">
          <div class="gl-flex gl-items-center gl-justify-between gl-mb-4">
            <h3 class="gl-text-base gl-leading-20 gl-font-bold gl-text-strong">Legend</h3>
          </div>
          <div class="gl-space-y-3">
            <div v-if="capabilities.epics" class="gl-flex gl-items-center gl-gap-3 gl-min-w-max">
              <div class="gl-flex gl-items-center gl-gap-3">
                <div
                  class="gl-w-6 gl-h-6 gl-rounded-full bg-(--gl-status-brand-icon-color) gl-flex gl-items-center gl-justify-center"
                >
                  <component :is="icons.epic" class="gl-fill-neutral-0" />
                </div>
                <span class="gl-text-base gl-leading-20 gl-text-default">Epic</span>
              </div>
              <span class="gl-text-sm gl-leading-16 gl-text-subtle">(Created by you)</span>
            </div>

            <div class="gl-flex gl-items-center gl-gap-3 gl-min-w-max">
              <div class="gl-flex gl-items-center gl-gap-3">
                <div
                  class="gl-w-6 gl-h-6 gl-rounded-full bg-(--gl-status-info-icon-color) gl-flex gl-items-center gl-justify-center"
                >
                  <component :is="icons.issue" class="gl-fill-neutral-0" />
                </div>
                <span class="gl-text-base gl-leading-20 gl-text-default">Issue</span>
              </div>
              <span class="gl-text-sm gl-leading-16 gl-text-subtle">(Created by you)</span>
            </div>

            <div class="gl-flex gl-items-center gl-gap-3 gl-min-w-max">
              <div class="gl-flex gl-items-center gl-gap-3">
                <div
                  class="gl-w-6 gl-h-6 gl-rounded-full bg-(--gl-status-success-icon-color) gl-flex gl-items-center gl-justify-center"
                >
                  <component :is="icons.mr" class="gl-fill-neutral-0" />
                </div>
                <span class="gl-text-base gl-leading-20 gl-text-default">Merge Request</span>
              </div>
            </div>

            <div class="gl-flex gl-items-center gl-gap-3 gl-min-w-max">
              <div class="gl-flex gl-items-center gl-gap-3">
                <div
                  class="gl-w-6 gl-h-6 gl-rounded-full bg-(--gl-status-neutral-icon-color) gl-flex gl-items-center gl-justify-center"
                >
                  <component :is="icons.mr" class="gl-fill-neutral-0" />
                </div>
                <div
                  class="gl-w-6 gl-h-6 gl-rounded-full bg-(--gl-status-neutral-icon-color) gl-flex gl-items-center gl-justify-center"
                >
                  <component :is="icons.issue" class="gl-fill-neutral-0" />
                </div>
                <div
                  v-if="capabilities.epics"
                  class="gl-w-6 gl-h-6 gl-rounded-full bg-(--gl-status-neutral-icon-color) gl-flex gl-items-center gl-justify-center"
                >
                  <component :is="icons.epic" class="gl-fill-neutral-0" />
                </div>
                <span class="gl-text-base gl-leading-20 gl-text-subtle">Indirectly related</span>
              </div>
            </div>
          </div>
        </div>

        <div
          v-if="hasActiveFilters"
          class="gl-bg-default gl-rounded-xl gl-shadow-lg gl-border-1 gl-border-default gl-p-5"
        >
          <h3 class="gl-text-base gl-leading-20 gl-font-bold gl-text-strong gl-mb-4">Active Filters</h3>
          <div class="gl-space-y-3">
            <div v-if="selectedMrTypes.length > 0" class="gl-space-y-2">
              <span class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-subtle">MR Types</span>
              <div class="gl-flex gl-flex-wrap gl-gap-3">
                <span
                  v-for="type in selectedMrTypes"
                  :key="type"
                  class="gl-px-3 gl-py-2 gl-text-sm gl-leading-16 gl-rounded-full gl-bg-status-success gl-text-status-success"
                >
                  {{ type }}
                </span>
              </div>
            </div>

            <div v-if="showUserCreatedEpics || showUserCreatedIssues" class="gl-space-y-2">
              <span class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-subtle">User Created Content</span>
              <div class="gl-flex gl-flex-wrap gl-gap-3">
                <span
                  v-if="showUserCreatedEpics"
                  class="gl-px-3 gl-py-2 gl-text-sm gl-leading-16 gl-rounded-full gl-bg-status-brand gl-text-status-brand"
                >
                  Created Epics Only
                </span>
                <span
                  v-if="showUserCreatedIssues"
                  class="gl-px-3 gl-py-2 gl-text-sm gl-leading-16 gl-rounded-full gl-bg-status-info gl-text-status-info"
                >
                  Created Issues Only
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

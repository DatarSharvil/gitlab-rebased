<script setup lang="ts">
import { computed } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../components/CapabilityNotice.vue';
import { type ProjectPathRecord, useRecordFilter } from '../components/composables/useRecordFilter';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import { formatNumber } from '../components/utils';
import { type LanguageSource, languageTally } from '../figures/languageTally';
import { percentageOf } from '../figures/percentage';
import RoleProjectFilter from './RoleProjectFilter.vue';

const props = defineProps<{
  publicAssignedMergeRequests: (LanguageSource & ProjectPathRecord)[];
  publicAuthoredMergeRequests: (LanguageSource & ProjectPathRecord)[];
  publicReviewedMergeRequests: (LanguageSource & ProjectPathRecord)[];
  capabilities: RunCapabilities;
}>();

const {
  role,
  roleOptions,
  project,
  projectOptions,
  records: mergeRequests,
} = useRecordFilter({
  byRole: () => ({
    authored: props.publicAuthoredMergeRequests,
    reviewed: props.publicReviewedMergeRequests,
    assigned: props.publicAssignedMergeRequests,
  }),
});

const languages = computed(() => languageTally(mergeRequests.value));
</script>

<template>
  <RebasedCard title="Top languages">
    <template v-if="capabilities.diffStats" #filters>
      <RoleProjectFilter
        v-model:role="role"
        v-model:project="project"
        :role-options="roleOptions"
        :project-options="projectOptions"
      />
    </template>

    <div class="gl-space-y-4 sm:gl-space-y-5">
      <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" />
      <template v-else>
        <div
          class="gl-grid gl-grid-cols-2 sm:gl-grid-cols-2 md:gl-grid-cols-3 lg:gl-grid-cols-4 xl:gl-grid-cols-5 gl-gap-3 sm:gl-gap-4"
        >
          <RebasedCard v-for="stat in languages" :key="stat.name" variant="subtle" padding="compact">
            <div class="gl-flex gl-items-center gl-gap-3">
              <div class="gl-w-3 gl-h-3 gl-rounded-full" :style="{ backgroundColor: stat.color }"></div>
              <h4 class="gl-heading-6 gl-mb-0">
                {{ stat.name }}
              </h4>
            </div>
            <div class="gl-mt-2 sm:gl-mt-2-5 gl-space-y-1 gl-text-sm gl-leading-16 sm:gl-text-sm sm:gl-leading-16">
              <div class="gl-flex gl-justify-between">
                <span class="gl-text-subtle">Files:</span>
                <span class="gl-font-semibold gl-text-strong">{{ stat.files }}</span>
              </div>
              <div class="gl-flex gl-justify-between">
                <span class="gl-text-subtle">Changes:</span>
                <span class="gl-font-semibold gl-text-strong">
                  {{ formatNumber(stat.lines) }}
                </span>
              </div>
              <div class="gl-flex gl-justify-between">
                <span class="gl-text-subtle">Ratio:</span>
                <span class="gl-font-semibold gl-text-strong">
                  {{ percentageOf(stat.additions, stat.lines).toFixed(1) }}%
                </span>
              </div>
            </div>
          </RebasedCard>
        </div>
      </template>
    </div>
  </RebasedCard>
</template>

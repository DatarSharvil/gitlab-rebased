<script setup lang="ts">
import { computed } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../../../components/CapabilityNotice/CapabilityNotice.vue';
import RebasedCard from '../../../components/RebasedCard/RebasedCard.vue';
import RebasedStat from '../../../components/RebasedStat/RebasedStat.vue';
import { formatNumber } from '../../../components/utils';
import { percentageOf } from '../../../figures/percentage';
import { type ProjectPathRecord, useRecordFilter } from '../../useRecordFilter';
import { type LanguageSource, languageTally } from '../languageTally';
import RoleProjectFilter from '../RoleProjectFilter/RoleProjectFilter.vue';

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
  <RebasedCard title="Merge request diff stats">
    <template v-if="capabilities.diffStats" #filters>
      <RoleProjectFilter
        v-model:role="role"
        v-model:project="project"
        :role-options="roleOptions"
        :project-options="projectOptions"
      />
    </template>
    <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" />
    <template v-else>
      <RebasedStat
        title="Languages"
        :value="languages.length"
        description="in the files changed"
        count-up
        class="gl-mb-5"
      />

      <div class="gl-flex gl-mb-5 gl-h-6 gl-rounded-full gl-overflow-hidden gl-bg-strong">
        <div
          v-for="language in languages"
          :key="language.name"
          class="gl-h-full"
          :style="{ backgroundColor: language.color, width: `${language.share}%` }"
          :title="`${language.name}: ${language.share.toFixed(1)}%`"
        ></div>
      </div>

      <div class="gl-grid gl-grid-cols-2 md:gl-grid-cols-3 gl-gap-3 sm:gl-gap-4">
        <RebasedCard v-for="language in languages" :key="language.name" variant="subtle" padding="compact">
          <div class="gl-flex gl-items-center gl-gap-3">
            <div class="gl-w-3 gl-h-3 gl-rounded-full" :style="{ backgroundColor: language.color }"></div>
            <h4 class="gl-heading-6 gl-mb-0">{{ language.name }}</h4>
            <span class="gl-ml-auto gl-text-sm gl-leading-16 gl-text-subtle">{{ language.share.toFixed(1) }}%</span>
          </div>
          <dl class="gl-mt-2 gl-mb-0 gl-space-y-1 gl-text-sm gl-leading-16">
            <div class="gl-flex gl-justify-between">
              <dt class="gl-text-subtle">Files</dt>
              <dd class="gl-font-semibold gl-text-strong">{{ language.files }}</dd>
            </div>
            <div class="gl-flex gl-justify-between">
              <dt class="gl-text-subtle">Lines</dt>
              <dd class="gl-font-semibold gl-text-strong">{{ formatNumber(language.lines) }}</dd>
            </div>
            <div class="gl-flex gl-justify-between">
              <dt class="gl-text-subtle">Added / deleted</dt>
              <dd class="gl-flex gl-gap-2 gl-font-semibold">
                <span class="gl-text-success">+{{ formatNumber(language.additions) }}</span>
                <span class="gl-text-danger">−{{ formatNumber(language.deletions) }}</span>
              </dd>
            </div>
            <div class="gl-flex gl-justify-between">
              <dt class="gl-text-subtle">Additions ratio</dt>
              <dd class="gl-font-semibold gl-text-strong">
                {{ percentageOf(language.additions, language.lines).toFixed(1) }}%
              </dd>
            </div>
          </dl>
        </RebasedCard>
      </div>
    </template>
  </RebasedCard>
</template>

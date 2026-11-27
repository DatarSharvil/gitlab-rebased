<script setup lang="ts">
import { computed } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../../components/CapabilityNotice.vue';
import { formatFigure } from '../../components/figureFormat';
import { progressShare } from '../../components/rebased/progressBar';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import RebasedStat from '../../components/rebased/RebasedStat.vue';
import { formatNumber } from '../../components/utils';
import { percentageOf } from '../../figures/percentage';
import { type ProjectPathRecord, useRecordFilter } from '../useRecordFilter';
import { type LanguageSource, languageTally } from './languageTally';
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

const tally = computed(() => languageTally(mergeRequests.value));
const languages = computed(() => tally.value.languages);
const mostFiles = computed(() => languages.value[0]?.files ?? 0);
</script>

<template>
  <RebasedCard variant="unboxed" title="Merge request diff stats">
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
        variant="hairline"
        :value="languages.length"
        :unit="languages.length === 1 ? 'language' : 'languages'"
        :description="`across ${formatFigure(tally.files)} changed ${tally.files === 1 ? 'file' : 'files'}`"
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

      <section v-if="languages.length" aria-label="Languages" class="@container gl-max-h-[17.5rem] gl-overflow-y-auto">
        <table class="gl-w-full gl-text-sm gl-leading-16 gl-tabular-nums">
          <thead class="gl-sticky gl-top-0 gl-z-1 gl-bg-default">
            <tr class="gl-text-left gl-text-subtle">
              <th class="gl-pb-2 gl-font-normal">Language</th>
              <th class="gl-w-2/5 gl-pb-2 gl-font-normal">Share of files</th>
              <th class="gl-pb-2 gl-text-right gl-font-normal">Files</th>
              <th class="gl-hidden @min-[24rem]:gl-table-cell gl-pb-2 gl-text-right gl-font-normal">Lines</th>
              <th class="gl-hidden @min-[28rem]:gl-table-cell gl-pb-2 gl-text-right gl-font-normal">Added / deleted</th>
              <th class="gl-hidden @min-[36rem]:gl-table-cell gl-pb-2 gl-text-right gl-font-normal">Additions ratio</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="language in languages" :key="language.name" class="gl-border-t-1 gl-border-subtle">
              <td class="gl-py-2 gl-pr-3">
                <span class="gl-flex gl-items-center gl-gap-2 gl-min-w-0">
                  <span
                    class="gl-w-3 gl-h-3 gl-shrink-0 gl-rounded-full"
                    :style="{ backgroundColor: language.color }"
                  ></span>
                  <span class="gl-truncate gl-font-semibold gl-text-strong">{{ language.name }}</span>
                </span>
              </td>
              <td class="gl-py-2 gl-pr-3">
                <span class="gl-flex gl-items-center gl-gap-2">
                  <span class="gl-flex-1 gl-h-3">
                    <span
                      class="gl-block gl-h-full gl-rounded-full"
                      :style="{
                        backgroundColor: language.color,
                        width: `${progressShare(language.files, mostFiles)}%`,
                      }"
                    ></span>
                  </span>
                  <span class="gl-w-9 gl-text-right gl-text-subtle">{{ language.share.toFixed(1) }}%</span>
                </span>
              </td>
              <td class="gl-py-2 gl-text-right gl-font-semibold gl-text-strong">{{ language.files }}</td>
              <td class="gl-hidden @min-[24rem]:gl-table-cell gl-py-2 gl-pl-3 gl-text-right">
                {{ formatNumber(language.lines) }}
              </td>
              <td class="gl-hidden @min-[28rem]:gl-table-cell gl-py-2 gl-pl-3 gl-text-right gl-whitespace-nowrap">
                <span class="gl-text-success">+{{ formatNumber(language.additions) }}</span>
                <span class="gl-ml-2 gl-text-danger">−{{ formatNumber(language.deletions) }}</span>
              </td>
              <td class="gl-hidden @min-[36rem]:gl-table-cell gl-py-2 gl-pl-3 gl-text-right">
                {{ percentageOf(language.additions, language.lines).toFixed(1) }}%
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </RebasedCard>
</template>

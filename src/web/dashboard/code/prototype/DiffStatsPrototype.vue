<!--
  PROTOTYPE for #573, throwaway. Three variants of the language section of GitLabDiffAnalytics.vue,
  switchable from the floating bar or the `variant` control: A cards, B table, C bar + inspector, D table of every language that scrolls.
  The stat phrase and the role/project filter are shared, so only the language section differs.
-->
<script setup lang="ts">
import { computed } from 'vue';
import CountUp from '../../../components/countup/CountUp.vue';
import { formatFigure } from '../../../components/figureFormat';
import RebasedCard from '../../../components/rebased/RebasedCard.vue';
import { STAT_COUNT_UP_SECONDS, STAT_DESCRIPTION, STAT_UNIT, STAT_VALUE } from '../../../components/rebased/stat';
import { type ProjectPathRecord, useRecordFilter } from '../../useRecordFilter';
import { type LanguageSource, languageTally } from '../languageTally';
import RoleProjectFilter from '../RoleProjectFilter.vue';
import PrototypeSwitcher from './PrototypeSwitcher.vue';
import VariantCards from './VariantCards.vue';
import VariantInspector from './VariantInspector.vue';
import VariantTable from './VariantTable.vue';
import VariantTableScroll from './VariantTableScroll.vue';

const props = defineProps<{
  publicAssignedMergeRequests: (LanguageSource & ProjectPathRecord)[];
  publicAuthoredMergeRequests: (LanguageSource & ProjectPathRecord)[];
  publicReviewedMergeRequests: (LanguageSource & ProjectPathRecord)[];
  top: number;
}>();

const variant = defineModel<string>('variant', { required: true });

const VARIANTS = [
  { key: 'A', name: 'Cards, top N + Other' },
  { key: 'B', name: 'Compact table, bar in each row' },
  { key: 'C', name: 'Bar + chips + one inspector' },
  { key: 'D', name: 'Table, every language, scrolls past ten' },
] as const;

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
const files = computed(() => languages.value.reduce((total, language) => total + language.files, 0));
</script>

<template>
  <RebasedCard title="Merge request diff stats">
    <template #filters>
      <RoleProjectFilter
        v-model:role="role"
        v-model:project="project"
        :role-options="roleOptions"
        :project-options="projectOptions"
      />
    </template>

    <RebasedCard variant="subtle" class="gl-text-center gl-mb-5">
      <div :class="STAT_VALUE">
        <CountUp :key="languages.length" :end-val="languages.length" :duration="STAT_COUNT_UP_SECONDS" />
        <span :class="STAT_UNIT">{{ languages.length === 1 ? 'language' : 'languages' }}</span>
      </div>
      <div :class="STAT_DESCRIPTION">
        across {{ formatFigure(files) }} changed {{ files === 1 ? 'file' : 'files' }}
      </div>
    </RebasedCard>

    <VariantCards v-if="variant === 'A'" :languages="languages" :top="top" />
    <VariantTable v-else-if="variant === 'B'" :languages="languages" :top="top" />
    <VariantInspector v-else-if="variant === 'C'" :languages="languages" :top="top" />
    <VariantTableScroll v-else :languages="languages" />

    <PrototypeSwitcher v-model="variant" :variants="VARIANTS" />
  </RebasedCard>
</template>

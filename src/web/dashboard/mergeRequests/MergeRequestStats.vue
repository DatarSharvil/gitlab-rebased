<script setup lang="ts">
import { computed, ref } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import RebasedSegmentedControl from '../../components/rebased/RebasedSegmentedControl.vue';
import RebasedToggle from '../../components/rebased/RebasedToggle.vue';
import { type MergeRequestBuckets, population } from '../../projections/population';
import HighlightList from '../HighlightList.vue';
import KpiStrip from '../KpiStrip.vue';
import TrendChart from '../TrendChart.vue';
import { TREND_VIEWS, type TrendView } from '../trendSeries';
import { useShowing } from '../useShowing';
import {
  mergeRequestHighlights,
  mergeRequestTotals,
  mergeRequestTrend,
  type PrivateAuthoredMergeRequest,
  type PrivateReviewedMergeRequest,
  type PublicAuthoredMergeRequest,
  type PublicReviewedMergeRequest,
  sizeAgainstTime,
} from './mergeRequestStats';
import SizeAgainstTime from './SizeAgainstTime.vue';

const props = defineProps<{
  authoredMergeRequests: MergeRequestBuckets<PublicAuthoredMergeRequest, PrivateAuthoredMergeRequest>;
  reviewedMergeRequests: MergeRequestBuckets<PublicReviewedMergeRequest, PrivateReviewedMergeRequest>;
  capabilities: RunCapabilities;
}>();

const view = ref<TrendView>('monthly');
const metric = ref<'count' | 'lines'>('count');

const metrics = computed(() => [
  { value: 'count' as const, text: 'Count' },
  ...(props.capabilities.diffStats ? [{ value: 'lines' as const, text: 'Lines' }] : []),
]);

const showing = useShowing();
const { includePrivate } = showing;

const withheld = computed(() => showing.offered(props.authoredMergeRequests, props.reviewedMergeRequests));

const authored = computed(() => showing.of(props.authoredMergeRequests));
const reviewed = computed(() => showing.of(props.reviewedMergeRequests));

const kpis = computed(() => {
  const totals = mergeRequestTotals(authored.value, reviewed.value);
  return [
    { title: 'Authored', value: totals.authored },
    { title: 'Reviewed', value: totals.reviewed },
    { title: 'Commits', value: totals.commits },
    { title: 'Projects', value: totals.projects },
    {
      title: 'Lines +/−',
      value: totals.added + totals.deleted,
      description: `+${totals.added.toLocaleString()} / −${totals.deleted.toLocaleString()}`,
      needs: 'diffStats' as const,
    },
  ];
});

const trend = computed(() => mergeRequestTrend(authored.value, reviewed.value, view.value, metric.value));

const sizes = computed(() => sizeAgainstTime(authored.value, props.capabilities.diffStats));

const highlights = computed(() =>
  mergeRequestHighlights(
    population(props.authoredMergeRequests),
    population(props.reviewedMergeRequests),
    props.capabilities.diffStats,
  ),
);
</script>

<template>
  <RebasedCard variant="unboxed" title="Merge requests">
    <template #filters>
      <RebasedSegmentedControl v-model="view" :options="TREND_VIEWS" />
      <RebasedSegmentedControl v-model="metric" :options="metrics" />
      <RebasedToggle v-if="withheld" v-model="includePrivate" label="Include private" />
    </template>

    <KpiStrip :kpis="kpis" :capabilities="capabilities" class="gl-mb-5" />
    <TrendChart
      :trend="trend"
      :view="view"
      :value-axis="metric === 'count' ? 'Number of merge requests' : 'Lines changed'"
      :unit="metric === 'count' ? undefined : 'lines'"
    />
    <SizeAgainstTime :points="sizes" :diff-stats="capabilities.diffStats" />
    <HighlightList :highlights="highlights" />
  </RebasedCard>
</template>

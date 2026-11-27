<script setup lang="ts">
import { computed, ref } from 'vue';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../../components/CapabilityNotice.vue';
import CountUp from '../../components/countup/CountUp.vue';
import {
  PROGRESS_ROW,
  PROGRESS_ROW_BAR,
  PROGRESS_ROW_COUNT,
  PROGRESS_ROW_LABEL,
  PROGRESS_ROWS,
  PROGRESS_ROWS_STYLE,
} from '../../components/rebased/progressBar';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import RebasedProgressBar from '../../components/rebased/RebasedProgressBar.vue';
import RebasedSegmentedControl from '../../components/rebased/RebasedSegmentedControl.vue';
import RebasedToggle from '../../components/rebased/RebasedToggle.vue';
import { type EpicBuckets, type IssueBuckets, population } from '../../projections/population';
import HighlightList from '../HighlightList.vue';
import KpiStrip from '../KpiStrip.vue';
import TrendChart from '../TrendChart.vue';
import { TREND_VIEWS, type TrendView } from '../trendSeries';
import { useShowing } from '../useShowing';
import {
  issueEpicHighlights,
  issueEpicTrend,
  itemTotals,
  openedAndClosed,
  type PrivateStatsEpic,
  type PrivateStatsIssue,
  type PublicStatsEpic,
  type PublicStatsIssue,
  type StatsItem,
  topLabels,
} from './issueEpicStats';
import OpenedAndClosed from './OpenedAndClosed.vue';

const props = defineProps<{
  issues: IssueBuckets<PublicStatsIssue, PrivateStatsIssue>;
  epics: EpicBuckets<PublicStatsEpic, PrivateStatsEpic>;
  capabilities: RunCapabilities;
}>();

const ITEM_TYPES = [
  { value: 'issues', text: 'Issues' },
  { value: 'epics', text: 'Epics' },
] as const;

const itemType = ref<'issues' | 'epics'>('issues');
const chosenView = ref<TrendView>('monthly');

const ofIssues = computed(() => itemType.value === 'issues');
const view = computed(() => (ofIssues.value ? chosenView.value : 'monthly'));
const epicsUnavailable = computed(() => !ofIssues.value && !props.capabilities.epics);
const assignedMissing = computed(() => !ofIssues.value && !props.capabilities.assignedEpics);

const showing = useShowing();
const { includePrivate } = showing;

const family = computed(() => (ofIssues.value ? props.issues : props.epics));
const withheld = computed(() => showing.offered(family.value));
const items = computed((): StatsItem[] =>
  showing.of<PublicStatsIssue | PublicStatsEpic, PrivateStatsIssue | PrivateStatsEpic>(family.value),
);

const kpis = computed(() => {
  const totals = itemTotals(items.value);
  return [
    { title: 'Authored', value: totals.authored },
    { title: 'Assigned', value: totals.assigned, needs: ofIssues.value ? undefined : ('assignedEpics' as const) },
    { title: 'Closed', value: totals.closed },
    { title: 'Comments', value: totals.comments },
    { title: ofIssues.value ? 'Projects' : 'Groups', value: totals.places },
    ...(ofIssues.value
      ? [
          { title: 'Total weight', value: totals.weight, needs: 'issueWeight' as const },
          { title: 'Blocking', value: totals.blocking, needs: 'issueBlocking' as const },
        ]
      : []),
  ];
});

const labelTally = computed(() => topLabels(items.value));

const trend = computed(() => issueEpicTrend(items.value, view.value, !assignedMissing.value));

const opened = computed(() => openedAndClosed(items.value, view.value));

const highlights = computed(() =>
  issueEpicHighlights(population<StatsItem, StatsItem>(family.value), ofIssues.value ? 'issue' : 'epic'),
);
</script>

<template>
  <RebasedCard variant="unboxed" title="Issues and epics">
    <template #filters>
      <RebasedSegmentedControl v-model="itemType" :options="ITEM_TYPES" look="joined" />
      <RebasedSegmentedControl v-if="ofIssues" v-model="chosenView" :options="TREND_VIEWS" />
      <RebasedToggle v-if="withheld" v-model="includePrivate" label="Include private" />
    </template>

    <CapabilityNotice v-if="epicsUnavailable" capability="epics" />
    <template v-else>
      <KpiStrip :kpis="kpis" :capabilities="capabilities" class="gl-mb-5" />
      <TrendChart :trend="trend" :view="view" :value-axis="`Number of ${itemType}`" />

      <OpenedAndClosed v-if="opened" :figure="opened" :view="view" :noun="itemType" class="gl-mt-5" />

      <RebasedCard v-if="labelTally.length" class="gl-mt-5">
        <p class="gl-text-sm gl-leading-16 gl-font-semibold gl-text-subtle gl-mb-5">Top labels</p>
        <div :class="[PROGRESS_ROWS, 'gl-gap-y-4']" :style="PROGRESS_ROWS_STYLE">
          <div v-for="[ label, count ] in labelTally" :key="label" :class="PROGRESS_ROW">
            <span :class="PROGRESS_ROW_LABEL">{{ label }}</span>
            <RebasedProgressBar :class="PROGRESS_ROW_BAR" :value="count" :max="labelTally[0][1]" :label="label" />
            <span :class="PROGRESS_ROW_COUNT">
              <CountUp :end-val="count" :duration="2" />
            </span>
          </div>
        </div>
      </RebasedCard>

      <HighlightList :highlights="highlights" />
    </template>
  </RebasedCard>
</template>

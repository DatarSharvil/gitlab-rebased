<script setup lang="ts">
import { LineChart } from 'echarts/charts';
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  ToolboxComponent,
  TooltipComponent,
} from 'echarts/components';
import { computed, ref } from 'vue';
import VChart from 'vue-echarts';
import type { RunCapabilities } from '~/shared/capabilities';
import { lineTrend, MONTHS } from '../components/charts';
import { useChart } from '../components/composables/useChart';
import { useShowing } from '../components/composables/useShowing';
import MergeRequestList from '../components/MergeRequestList.vue';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import RebasedIcon from '../components/rebased/RebasedIcon.vue';
import RebasedSegmentedControl from '../components/rebased/RebasedSegmentedControl.vue';
import RebasedToggle from '../components/rebased/RebasedToggle.vue';
import { busiestMilestone } from '../figures/milestones';
import { itemised, type MergeRequestBuckets, population } from '../projections/population';
import { largestMergeRequest, milestoneTotals, monthlyTotals, type TrendMergeRequest } from './mergeRequestTrends';
import { trendSeries } from './trendSeries';

const props = defineProps<{
  instanceUrl: string;
  assignedMRs: MergeRequests;
  authoredMRs: MergeRequests;
  reviewedMRs: MergeRequests;
  capabilities: RunCapabilities;
}>();

const { colors, theme } = useChart([
  LineChart,
  TooltipComponent,
  GridComponent,
  LegendComponent,
  DataZoomComponent,
  ToolboxComponent,
]);

type Listed = { title: string; webUrl: string; authorUsername: string };
type Milestoned = TrendMergeRequest & { milestone?: string | null };
type PublicMergeRequest = Milestoned & Listed;
type MergeRequests = MergeRequestBuckets<PublicMergeRequest, Milestoned>;
type MergeRequest = Milestoned;

const VIEW_MODES = [
  { value: 'monthly', text: 'Monthly' },
  { value: 'milestone', text: 'By milestone' },
] as const;

const SORT_MODES = [
  { value: 'merged', text: 'Merged date' },
  { value: 'created', text: 'Created date' },
] as const;

const viewMode = ref<'monthly' | 'milestone'>('monthly');
const metricMode = ref<'count' | 'lines'>('count');
const showMRsWithoutMilestone = ref(false);
const sortMode = ref<'merged' | 'created'>('merged');
const showOpenMRs = ref(false);

const metricModes = computed(() => [
  { value: 'count' as const, text: 'Merge request count' },
  ...(props.capabilities.diffStats ? [{ value: 'lines' as const, text: 'Lines changed' }] : []),
]);

const showing = useShowing();
const { includePrivate } = showing;

const hasPrivateMRs = computed(() => showing.offered(props.assignedMRs, props.authoredMRs, props.reviewedMRs));

const monthlySeries = (mrs: MergeRequests) => monthlyTotals(showing.of(mrs), metricMode.value, sortMode.value);

const milestoneSeries = (mrs: MergeRequests) => milestoneTotals(showing.of(mrs), metricMode.value, sortMode.value);

const monthlyData = computed(() => ({
  assigned: monthlySeries(props.assignedMRs),
  authored: monthlySeries(props.authoredMRs),
  reviewed: monthlySeries(props.reviewedMRs),
}));

const milestoneData = computed(() => ({
  assigned: milestoneSeries(props.assignedMRs),
  authored: milestoneSeries(props.authoredMRs),
  reviewed: milestoneSeries(props.reviewedMRs),
}));

const byRole = (keep: (mr: MergeRequest) => boolean) => {
  const narrow = (mrs: MergeRequests) => {
    const listed = itemised(mrs).filter(keep);
    const redacted = mrs.privateMergeRequests.filter(keep);
    const count = population({ publicMergeRequests: listed, privateMergeRequests: redacted }).length;
    return { itemised: listed, redacted, count };
  };

  const assigned = narrow(props.assignedMRs);
  const authored = narrow(props.authoredMRs);
  const reviewed = narrow(props.reviewedMRs);

  return { assigned, authored, reviewed, count: assigned.count + authored.count + reviewed.count };
};

const mrsWithoutMilestone = computed(() => byRole((mr) => !mr.milestone));

const openMRs = computed(() => byRole((mr) => !mr.mergedAt));

const ROLE_NAMES = { assigned: 'Assigned', authored: 'Authored', reviewed: 'Reviewed' } as const;

const chartOption = computed(() => {
  const monthly = viewMode.value === 'monthly';
  const { categories, data } = monthly
    ? { categories: MONTHS, data: monthlyData.value }
    : trendSeries(milestoneData.value);
  return lineTrend({
    categories,
    axis: monthly ? 'Month' : 'Milestone',
    valueAxis: metricMode.value === 'count' ? 'Number of merge requests' : 'Lines changed',
    unit: metricMode.value === 'count' ? undefined : 'lines',
    rotate: !monthly,
    series: (['assigned', 'authored', 'reviewed'] as const).map((role) => ({
      name: ROLE_NAMES[role],
      color: colors.value.series[role],
      data: data[role],
    })),
  });
});

const mrWithMostLinesChanged = computed(() => ({
  assigned: largestMergeRequest(itemised(props.assignedMRs)),
  authored: largestMergeRequest(itemised(props.authoredMRs)),
  reviewed: largestMergeRequest(itemised(props.reviewedMRs)),
}));

const milestoneWithMostMRs = computed(() => busiestMilestone(milestoneData.value.authored));
</script>

<template>
  <RebasedCard title="Merge request trends">
    <template #filters>
      <RebasedSegmentedControl v-model="viewMode" :options="VIEW_MODES" />

      <RebasedSegmentedControl v-model="metricMode" :options="metricModes" />

      <RebasedSegmentedControl v-model="sortMode" :options="SORT_MODES" />

      <RebasedToggle v-if="hasPrivateMRs" v-model="includePrivate" label="Include private" />
    </template>

    <div class="gl-h-48">
      <VChart :key="viewMode" :theme="theme" :option="chartOption" autoresize class="gl-w-full gl-h-full" />
    </div>
    <div class="gl-mt-3 gl-text-base gl-leading-20 gl-text-subtle gl-flex gl-flex-col gl-gap-3">
      <p>
        This chart shows the
        {{ metricMode === 'count' ? 'number of merge requests' : 'lines of code changed' }}
        over time (by {{ sortMode === 'merged' ? 'merge' : 'creation' }} date), categorized by your role (assigned,
        authored, or reviewed).
      </p>
      <p v-if="milestoneWithMostMRs[0]" class="gl-mt-3">
        You created the most merge requests in the
        <span class="gl-font-bold">
          {{ milestoneWithMostMRs[0] }}
        </span>
        milestone with
        <span class="gl-font-bold">
          {{ milestoneWithMostMRs[1] }}
        </span>
        merge requests.
      </p>
      <p v-if="capabilities.diffStats && mrWithMostLinesChanged.authored">
        Your largest merge request was
        <span class="gl-font-bold">
          <a
            :href="mrWithMostLinesChanged.authored.webUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="gl-text-link"
            >{{ mrWithMostLinesChanged.authored.title }}</a
          >
        </span>
        with
        <span class="gl-font-bold">
          {{ mrWithMostLinesChanged.authored.totalLinesAdded + mrWithMostLinesChanged.authored.totalLinesDeleted }}
        </span>
        lines changed.
      </p>
      <p v-if="capabilities.diffStats && mrWithMostLinesChanged.reviewed">
        Your largest merge request review was
        <span class="gl-font-bold">
          <a
            :href="mrWithMostLinesChanged.reviewed.webUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="gl-text-link"
            >{{ mrWithMostLinesChanged.reviewed.title }}</a
          >
        </span>
        with
        <span class="gl-font-bold">
          {{ mrWithMostLinesChanged.reviewed.totalLinesAdded + mrWithMostLinesChanged.reviewed.totalLinesDeleted }}
        </span>
        lines changed.
      </p>
    </div>

    <div v-if="viewMode === 'milestone'" class="gl-mt-7 gl-space-y-5">
      <button
        v-if="mrsWithoutMilestone.count"
        type="button"
        class="gl-flex gl-items-center gl-justify-between gl-w-full gl-text-500-fixed gl-leading-28 gl-font-bold gl-text-strong"
        @click="showMRsWithoutMilestone = !showMRsWithoutMilestone"
      >
        <div class="gl-flex gl-flex-row">
          <span>Merge requests without milestones</span
          ><span class="gl-text-subtle gl-ml-3"> ({{ mrsWithoutMilestone.count }}) </span>
        </div>
        <RebasedIcon
          name="chevron-down"
          :size="24"
          class="gl-transition-transform"
          :class="{ 'gl-rotate-180': showMRsWithoutMilestone }"
        />
      </button>
      <div v-show="showMRsWithoutMilestone" class="gl-space-y-2">
        <MergeRequestList
          v-if="mrsWithoutMilestone.assigned.count"
          title="Assigned merge requests without milestone"
          :instance-url="props.instanceUrl"
          :merge-requests="mrsWithoutMilestone.assigned.itemised"
          :private-merge-requests="mrsWithoutMilestone.assigned.redacted"
          :capabilities="capabilities"
        />
        <MergeRequestList
          v-if="mrsWithoutMilestone.authored.count"
          title="Authored merge requests without milestone"
          :instance-url="props.instanceUrl"
          :merge-requests="mrsWithoutMilestone.authored.itemised"
          :private-merge-requests="mrsWithoutMilestone.authored.redacted"
          :capabilities="capabilities"
        />
        <MergeRequestList
          v-if="mrsWithoutMilestone.reviewed.count"
          title="Reviewed merge requests without milestone"
          :instance-url="props.instanceUrl"
          :merge-requests="mrsWithoutMilestone.reviewed.itemised"
          :private-merge-requests="mrsWithoutMilestone.reviewed.redacted"
          :capabilities="capabilities"
        />
      </div>
    </div>
    <button
      v-if="openMRs.count"
      type="button"
      class="gl-flex gl-items-center gl-justify-between gl-w-full gl-text-500-fixed gl-leading-28 gl-font-bold gl-text-strong gl-mt-5"
      @click="showOpenMRs = !showOpenMRs"
    >
      <div class="gl-flex gl-flex-row">
        <span>Open merge requests</span><span class="gl-text-subtle gl-ml-3"> ({{ openMRs.count }}) </span>
      </div>
      <RebasedIcon
        name="chevron-down"
        :size="24"
        class="gl-transition-transform"
        :class="{ 'gl-rotate-180': showOpenMRs }"
      />
    </button>
    <div v-show="showOpenMRs" class="gl-space-y-2 gl-mt-3">
      <MergeRequestList
        v-if="openMRs.assigned.count"
        title="Open assigned merge requests"
        :instance-url="props.instanceUrl"
        :merge-requests="openMRs.assigned.itemised"
        :private-merge-requests="openMRs.assigned.redacted"
        :capabilities="capabilities"
      />
      <MergeRequestList
        v-if="openMRs.authored.count"
        title="Open authored merge requests"
        :instance-url="props.instanceUrl"
        :merge-requests="openMRs.authored.itemised"
        :private-merge-requests="openMRs.authored.redacted"
        :capabilities="capabilities"
      />
      <MergeRequestList
        v-if="openMRs.reviewed.count"
        title="Open reviewed merge requests"
        :instance-url="props.instanceUrl"
        :merge-requests="openMRs.reviewed.itemised"
        :private-merge-requests="openMRs.reviewed.redacted"
        :capabilities="capabilities"
      />
    </div>
  </RebasedCard>
</template>

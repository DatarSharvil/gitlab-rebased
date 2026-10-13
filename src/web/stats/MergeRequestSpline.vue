<script setup lang="ts">
import type { EChartsOption } from 'echarts';
import { LineChart } from 'echarts/charts';
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  ToolboxComponent,
  TooltipComponent,
} from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { computed, ref } from 'vue';
import VChart from 'vue-echarts';
import type { RunCapabilities } from '~/shared/capabilities';
import {
  asAxisRows,
  axisTooltip,
  categoryAxis,
  gradientAreaSeries,
  legend,
  toolbox,
  tooltipShell,
} from '../components/charts';
import { useChartColors, useChartTheme } from '../components/composables/useChartColors';
import { useShowing } from '../components/composables/useShowing';
import MergeRequestList from '../components/MergeRequestList.vue';
import SegmentedControl from '../components/SegmentedControl.vue';
import ToggleSwitch from '../components/ToggleSwitch.vue';
import { busiestMilestone } from '../figures/milestones';
import { itemised, type MergeRequestBuckets, population } from '../projections/population';
import { largestMergeRequest, milestoneTotals, monthlyTotals, type TrendMergeRequest } from './mergeRequestTrends';

const props = defineProps<{
  instanceUrl: string;
  assignedMRs: MergeRequests;
  authoredMRs: MergeRequests;
  reviewedMRs: MergeRequests;
  capabilities: RunCapabilities;
}>();

use([CanvasRenderer, LineChart, TooltipComponent, GridComponent, LegendComponent, DataZoomComponent, ToolboxComponent]);

const colors = useChartColors();
const theme = useChartTheme();

type Listed = { title: string; webUrl: string; authorUsername: string };
type Milestoned = TrendMergeRequest & { milestone?: string | null };
type PublicMergeRequest = Milestoned & Listed;
type MergeRequests = MergeRequestBuckets<PublicMergeRequest, Milestoned>;
type MergeRequest = Milestoned;

const VIEW_MODES = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'milestone', label: 'By Milestone' },
] as const;

const SORT_MODES = [
  { value: 'merged', label: 'Merged Date' },
  { value: 'created', label: 'Created Date' },
] as const;

const viewMode = ref<'monthly' | 'milestone'>('monthly');
const metricMode = ref<'count' | 'lines'>('count');
const showDataLabels = ref(false);
const showMRsWithoutMilestone = ref(false);
const sortMode = ref<'merged' | 'created'>('merged');
const showOpenMRs = ref(false);

const metricModes = computed(() => [
  { value: 'count' as const, label: 'MR Count' },
  ...(props.capabilities.diffStats ? [{ value: 'lines' as const, label: 'Lines Changed' }] : []),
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

const yAxisName = computed(() => (metricMode.value === 'count' ? 'Number of MRs' : 'Lines Changed'));

const areaSeries = (name: string, color: string, data: number[]) =>
  gradientAreaSeries({
    name,
    color,
    data,
    fade: ['b3', '4d'],
    showLabel: showDataLabels.value,
    labelColor: colors.value.text,
  });

const allMilestones = computed(() =>
  Array.from(
    new Set([
      ...milestoneData.value.assigned.map(([m]) => m),
      ...milestoneData.value.authored.map(([m]) => m),
      ...milestoneData.value.reviewed.map(([m]) => m),
    ]),
  ),
);

const baseChartOption = computed<EChartsOption>(() => ({
  textStyle: { color: colors.value.text },
  toolbox: toolbox({ color: colors.value.icon, zoomAxis: 'x' }),
  dataZoom: [{ type: 'inside' }, { type: 'slider', bottom: 44 }],
  tooltip: {
    trigger: 'axis',
    ...tooltipShell(colors.value),
    formatter: (params) =>
      axisTooltip(asAxisRows(params), (value) =>
        metricMode.value === 'count' ? Number(value).toFixed(0) : `${Number(value).toLocaleString()} lines`,
      ),
  },
  legend: legend({ color: colors.value.axisText }),
  yAxis: {
    type: 'value',
    name: yAxisName.value,
    nameLocation: 'middle' as const,
    nameGap: 48,
    axisLabel: { color: colors.value.axisText },
  },
}));

const monthlyChartOption = computed<EChartsOption>(() => ({
  ...baseChartOption.value,
  grid: { left: 58, right: '4%', bottom: 96, top: '8%', containLabel: true },
  xAxis: {
    type: 'category',
    data: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    name: 'Month',
    nameLocation: 'middle' as const,
    nameGap: 30,
    axisLabel: { color: colors.value.axisText },
  },
  series: [
    areaSeries('Assigned', '#3B82F6', monthlyData.value.assigned),
    areaSeries('Authored', '#10B981', monthlyData.value.authored),
    areaSeries('Reviewed', '#6366F1', monthlyData.value.reviewed),
  ],
}));

const byMilestone = (series: [string, number][]) =>
  allMilestones.value.map((milestone) => series.find(([m]) => m === milestone)?.[1] || 0);

const milestoneChartOption = computed<EChartsOption>(() => ({
  ...baseChartOption.value,
  grid: { left: 58, right: '4%', bottom: 110, top: '8%', containLabel: true },
  xAxis: categoryAxis({ data: allMilestones.value, name: 'Milestone', rotate: true, color: colors.value.axisText }),
  series: [
    areaSeries('Assigned', '#3B82F6', byMilestone(milestoneData.value.assigned)),
    areaSeries('Authored', '#10B981', byMilestone(milestoneData.value.authored)),
    areaSeries('Reviewed', '#6366F1', byMilestone(milestoneData.value.reviewed)),
  ],
}));

const mrWithMostLinesChanged = computed(() => ({
  assigned: largestMergeRequest(itemised(props.assignedMRs)),
  authored: largestMergeRequest(itemised(props.authoredMRs)),
  reviewed: largestMergeRequest(itemised(props.reviewedMRs)),
}));

const milestoneWithMostMRs = computed(() => busiestMilestone(milestoneData.value.authored));
</script>

<template>
  <div class="gl-p-5 gl-bg-default gl-rounded-xl gl-border-1 gl-border-default">
    <div class="gl-flex gl-flex-col gl-gap-5 gl-mb-6">
      <h2 class="gl-heading-3 gl-mb-0">Merge Request Trends</h2>
      <div class="gl-flex gl-flex-wrap gl-gap-5">
        <SegmentedControl v-model="viewMode" :options="VIEW_MODES" />

        <SegmentedControl v-model="metricMode" :options="metricModes" />

        <SegmentedControl v-model="sortMode" :options="SORT_MODES" />

        <ToggleSwitch v-model="showDataLabels" label="Show Labels" />

        <ToggleSwitch v-if="hasPrivateMRs" v-model="includePrivate" label="Include Private" />
      </div>
    </div>

    <div class="gl-h-48">
      <VChart
        v-if="viewMode === 'monthly'"
        :theme="theme"
        :option="monthlyChartOption"
        autoresize
        class="gl-w-full gl-h-full"
      />
      <VChart v-else :theme="theme" :option="milestoneChartOption" autoresize class="gl-w-full gl-h-full" />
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
        MRs.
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
        Your largest MR review was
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
          <span>Merge Requests Without Milestones</span
          ><span class="gl-text-subtle gl-ml-3"> ({{ mrsWithoutMilestone.count }}) </span>
        </div>
        <svg
          aria-hidden="true"
          class="gl-w-6 gl-h-6 gl-transition-transform"
          :class="{ 'gl-rotate-180': showMRsWithoutMilestone }"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      <div v-show="showMRsWithoutMilestone" class="gl-space-y-5">
        <MergeRequestList
          v-if="mrsWithoutMilestone.assigned.count"
          title="Assigned MRs Without Milestone"
          :instance-url="props.instanceUrl"
          :merge-requests="mrsWithoutMilestone.assigned.itemised"
          :private-merge-requests="mrsWithoutMilestone.assigned.redacted"
          :capabilities="capabilities"
        />
        <MergeRequestList
          v-if="mrsWithoutMilestone.authored.count"
          title="Authored MRs Without Milestone"
          :instance-url="props.instanceUrl"
          :merge-requests="mrsWithoutMilestone.authored.itemised"
          :private-merge-requests="mrsWithoutMilestone.authored.redacted"
          :capabilities="capabilities"
        />
        <MergeRequestList
          v-if="mrsWithoutMilestone.reviewed.count"
          title="Reviewed MRs Without Milestone"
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
        <span>Open Merge Requests</span><span class="gl-text-subtle gl-ml-3"> ({{ openMRs.count }}) </span>
      </div>
      <svg
        aria-hidden="true"
        class="gl-w-6 gl-h-6 gl-transition-transform"
        :class="{ 'gl-rotate-180': showOpenMRs }"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
      </svg>
    </button>
    <div v-show="showOpenMRs" class="gl-space-y-5 gl-mt-3">
      <MergeRequestList
        v-if="openMRs.assigned.count"
        title="Open Assigned MRs"
        :instance-url="props.instanceUrl"
        :merge-requests="openMRs.assigned.itemised"
        :private-merge-requests="openMRs.assigned.redacted"
        :capabilities="capabilities"
      />
      <MergeRequestList
        v-if="openMRs.authored.count"
        title="Open Authored MRs"
        :instance-url="props.instanceUrl"
        :merge-requests="openMRs.authored.itemised"
        :private-merge-requests="openMRs.authored.redacted"
        :capabilities="capabilities"
      />
      <MergeRequestList
        v-if="openMRs.reviewed.count"
        title="Open Reviewed MRs"
        :instance-url="props.instanceUrl"
        :merge-requests="openMRs.reviewed.itemised"
        :private-merge-requests="openMRs.reviewed.redacted"
        :capabilities="capabilities"
      />
    </div>
  </div>
</template>

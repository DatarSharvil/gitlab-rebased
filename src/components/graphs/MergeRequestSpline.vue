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
import type { z } from 'zod';
import type { mergeRequestsSchema, publicMergeRequestSchema } from '../../node/merge_request/merge_request_etl';
import type { RunCapabilities } from '../../shared/capabilities';
import { itemised, population } from '../../utils/population';
import { asAxisRows, axisTooltip, categoryAxis, gradientAreaSeries } from '../charts';
import { useDarkMode } from '../composables/useDarkMode';
import MergeRequestList from '../MergeRequestList.vue';

use([CanvasRenderer, LineChart, TooltipComponent, GridComponent, LegendComponent, DataZoomComponent, ToolboxComponent]);

const isDark = useDarkMode();

type MergeRequests = z.infer<typeof mergeRequestsSchema>;
type PublicMergeRequest = z.infer<typeof publicMergeRequestSchema>;
// A record from either bucket, which is what a predicate narrowing a whole family has to take.
type MergeRequest = PublicMergeRequest | MergeRequests['privateMergeRequests'][number];

const props = defineProps<{
  instanceUrl: string;
  assignedMRs: MergeRequests;
  authoredMRs: MergeRequests;
  reviewedMRs: MergeRequests;
  capabilities: RunCapabilities;
}>();

const viewMode = ref<'monthly' | 'milestone'>('monthly');
const metricMode = ref<'count' | 'lines'>('count');
const includePrivate = ref(false);
const showDataLabels = ref(false);
const showMRsWithoutMilestone = ref(false);
const sortMode = ref<'merged' | 'created'>('merged');
const showOpenMRs = ref(false);

const hasPrivateMRs = computed(
  () =>
    props.assignedMRs.privateMergeRequests.length > 0 ||
    props.authoredMRs.privateMergeRequests.length > 0 ||
    props.reviewedMRs.privateMergeRequests.length > 0,
);
const processMonthlyData = (
  mrs: z.infer<typeof mergeRequestsSchema>,
  mode: 'count' | 'lines',
  includePrivate: boolean,
) => {
  const monthlyData = new Array(12).fill(0);
  const mrsToProcess = includePrivate ? population(mrs) : itemised(mrs);

  for (const mr of mrsToProcess) {
    const date = sortMode.value === 'merged' ? mr.mergedAt : mr.createdAt;
    if (!date) continue;
    const month = new Date(date).getMonth();
    if (mode === 'count') {
      monthlyData[month]++;
    } else {
      monthlyData[month] += mr.totalLinesAdded + mr.totalLinesDeleted;
    }
  }
  return monthlyData;
};

// A private record's milestone is one redacted placeholder, so it names no milestone this chart
// has an axis entry for. Unlike the monthly chart above, there is no private half to include.
const processMilestoneData = (mrs: z.infer<typeof mergeRequestsSchema>, mode: 'count' | 'lines') => {
  const milestoneMap = new Map<string, number>();

  for (const mr of itemised(mrs)) {
    if (sortMode.value === 'merged' && !mr.mergedAt) continue;

    if (mr.milestone) {
      const currentValue = milestoneMap.get(mr.milestone) || 0;
      milestoneMap.set(mr.milestone, currentValue + (mode === 'count' ? 1 : mr.totalLinesAdded + mr.totalLinesDeleted));
    }
  }
  return Array.from(milestoneMap.entries()).sort((a, b) => {
    const numA = Number.parseInt(a[0], 10);
    const numB = Number.parseInt(b[0], 10);

    if (!Number.isNaN(numA) && !Number.isNaN(numB)) {
      return numA - numB;
    }

    return a[0].localeCompare(b[0]);
  });
};

const monthlyData = computed(() => ({
  assigned: processMonthlyData(props.assignedMRs, metricMode.value, includePrivate.value),
  authored: processMonthlyData(props.authoredMRs, metricMode.value, includePrivate.value),
  reviewed: processMonthlyData(props.reviewedMRs, metricMode.value, includePrivate.value),
}));

const milestoneData = computed(() => ({
  assigned: processMilestoneData(props.assignedMRs, metricMode.value),
  authored: processMilestoneData(props.authoredMRs, metricMode.value),
  reviewed: processMilestoneData(props.reviewedMRs, metricMode.value),
}));

// Narrowing both halves by the one predicate keeps them a pair, so every count a heading shows is
// the population of the list under it rather than the length of the rows that list can show.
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

const foreColor = computed(() => (isDark.value ? '#e5e7eb' : '#1f2937'));

const yAxisName = computed(() => (metricMode.value === 'count' ? 'Number of MRs' : 'Lines Changed'));

const areaSeries = (name: string, colour: string, data: number[]) =>
  gradientAreaSeries({
    name,
    colour,
    data,
    fade: ['b3', '4d'],
    showLabel: showDataLabels.value,
    labelColour: foreColor.value,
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
  textStyle: { color: foreColor.value },
  toolbox: {
    feature: { dataZoom: { yAxisIndex: 'none' }, restore: {}, saveAsImage: {} },
    iconStyle: { borderColor: foreColor.value },
  },
  dataZoom: [{ type: 'inside' }, { type: 'slider', bottom: 44 }],
  tooltip: {
    trigger: 'axis',
    backgroundColor: isDark.value ? 'rgba(23, 23, 23, 0.95)' : 'rgba(255, 255, 255, 0.95)',
    borderColor: 'transparent',
    textStyle: { color: isDark.value ? '#e5e5e5' : '#1f2937' },
    formatter: (params) =>
      axisTooltip(asAxisRows(params), (value) =>
        metricMode.value === 'count' ? Number(value).toFixed(0) : `${Number(value).toLocaleString()} lines`,
      ),
  },
  legend: { bottom: 0, textStyle: { color: foreColor.value } },
  yAxis: {
    type: 'value',
    name: yAxisName.value,
    nameLocation: 'middle' as const,
    nameGap: 48,
    axisLabel: { color: foreColor.value },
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
    axisLabel: { color: foreColor.value },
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
  xAxis: categoryAxis({ data: allMilestones.value, name: 'Milestone', rotate: true, colour: foreColor.value }),
  series: [
    areaSeries('Assigned', '#3B82F6', byMilestone(milestoneData.value.assigned)),
    areaSeries('Authored', '#10B981', byMilestone(milestoneData.value.authored)),
    areaSeries('Reviewed', '#6366F1', byMilestone(milestoneData.value.reviewed)),
  ],
}));

const mrWithMostLinesChanged = computed(() => {
  const findMostLines = (mrs: PublicMergeRequest[]) =>
    mrs.reduce<PublicMergeRequest | null>((max, mr) => {
      const totalLines = mr.totalLinesAdded + mr.totalLinesDeleted;
      const maxLines = max ? max.totalLinesAdded + max.totalLinesDeleted : 0;
      return totalLines > maxLines ? mr : max;
    }, null);

  return {
    assigned: findMostLines(itemised(props.assignedMRs)),
    authored: findMostLines(itemised(props.authoredMRs)),
    reviewed: findMostLines(itemised(props.reviewedMRs)),
  };
});

const milestoneWithMostMRs = computed(() => {
  const milestoneWithMostMRs = milestoneData.value.authored.reduce<[string, number]>(
    (acc, curr) => {
      const [milestone, count] = curr;
      if (!acc.length || count > acc[1]) {
        return [milestone, count];
      }
      return acc;
    },
    ['', 0],
  );
  return milestoneWithMostMRs;
});
</script>

<template>
  <div class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800">
    <div class="flex flex-col gap-4 mb-6">
      <h2 class="text-2xl font-bold text-neutral-900 dark:text-white">Merge Request Trends</h2>
      <div class="flex flex-wrap gap-4">
        <!-- View Mode Toggle -->
        <div class="flex gap-2">
          <button
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              viewMode === 'monthly'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="viewMode = 'monthly'"
          >
            Monthly
          </button>
          <button
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              viewMode === 'milestone'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="viewMode = 'milestone'"
          >
            By Milestone
          </button>
        </div>

        <!-- Metric Mode Toggle -->
        <div class="flex gap-2">
          <button
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              metricMode === 'count'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="metricMode = 'count'"
          >
            MR Count
          </button>
          <button
            v-if="capabilities.diffStats"
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              metricMode === 'lines'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="metricMode = 'lines'"
          >
            Lines Changed
          </button>
        </div>

        <!-- Sort Mode Toggle -->
        <div class="flex gap-2">
          <button
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              sortMode === 'merged'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="sortMode = 'merged'"
          >
            Merged Date
          </button>
          <button
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              sortMode === 'created'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="sortMode = 'created'"
          >
            Created Date
          </button>
        </div>

        <!-- Data Labels Toggle -->
        <div class="flex items-center">
          <label class="relative inline-flex items-center cursor-pointer">
            <input v-model="showDataLabels" type="checkbox" class="sr-only peer" />
            <div
              class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
            ></div>
            <span class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300 whitespace-nowrap"
              >Show Labels</span
            >
          </label>
        </div>

        <!-- Privacy Toggle -->
        <div v-if="hasPrivateMRs" class="flex items-center">
          <label class="relative inline-flex items-center cursor-pointer">
            <input v-model="includePrivate" type="checkbox" class="sr-only peer" />
            <div
              class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
            ></div>
            <span class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300 whitespace-nowrap"
              >Include Private</span
            >
          </label>
        </div>
      </div>
    </div>

    <div class="h-[400px]">
      <VChart v-if="viewMode === 'monthly'" :option="monthlyChartOption" autoresize class="w-full h-full" />
      <VChart v-else :option="milestoneChartOption" autoresize class="w-full h-full" />
    </div>
    <div class="mt-2 text-sm text-neutral-600 dark:text-neutral-400 flex flex-col gap-2">
      <p>
        This chart shows the
        {{ metricMode === 'count' ? 'number of merge requests' : 'lines of code changed' }}
        over time (by {{ sortMode === 'merged' ? 'merge' : 'creation' }} date), categorized by your role (assigned,
        authored, or reviewed).
      </p>
      <p v-if="milestoneWithMostMRs[0]" class="mt-2">
        You created the most merge requests in the
        <span class="font-bold">
          {{ milestoneWithMostMRs[0] }}
        </span>
        milestone with
        <span class="font-bold">
          {{ milestoneWithMostMRs[1] }}
        </span>
        MRs.
      </p>
      <p v-if="capabilities.diffStats && mrWithMostLinesChanged.authored">
        Your largest merge request was
        <span class="font-bold">
          <a :href="mrWithMostLinesChanged.authored.webUrl" target="_blank" class="text-blue-500 hover:text-blue-600">{{
            mrWithMostLinesChanged.authored.title
          }}</a>
        </span>
        with
        <span class="font-bold">
          {{ mrWithMostLinesChanged.authored.totalLinesAdded + mrWithMostLinesChanged.authored.totalLinesDeleted }}
        </span>
        lines changed.
      </p>
      <p v-if="capabilities.diffStats && mrWithMostLinesChanged.reviewed">
        Your largest MR review was
        <span class="font-bold">
          <a :href="mrWithMostLinesChanged.reviewed.webUrl" target="_blank" class="text-blue-500 hover:text-blue-600">{{
            mrWithMostLinesChanged.reviewed.title
          }}</a>
        </span>
        with
        <span class="font-bold">
          {{ mrWithMostLinesChanged.reviewed.totalLinesAdded + mrWithMostLinesChanged.reviewed.totalLinesDeleted }}
        </span>
        lines changed.
      </p>
    </div>

    <div v-if="viewMode === 'milestone'" class="mt-8 space-y-4">
      <button
        v-if="mrsWithoutMilestone.count"
        class="flex items-center justify-between w-full text-lg font-semibold text-neutral-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400"
        @click="showMRsWithoutMilestone = !showMRsWithoutMilestone"
      >
        <div class="flex flex-row">
          <span>Merge Requests Without Milestones</span
          ><span class="text-neutral-500 dark:text-neutral-400 ml-2"> ({{ mrsWithoutMilestone.count }}) </span>
        </div>
        <svg
          class="w-6 h-6 transition-transform"
          :class="{ 'rotate-180': showMRsWithoutMilestone }"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      <div v-show="showMRsWithoutMilestone" class="space-y-4">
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
    <!-- Open MRs Section -->
    <button
      v-if="openMRs.count"
      class="flex items-center justify-between w-full text-lg font-semibold text-neutral-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 mt-4"
      @click="showOpenMRs = !showOpenMRs"
    >
      <div class="flex flex-row">
        <span>Open Merge Requests</span
        ><span class="text-neutral-500 dark:text-neutral-400 ml-2"> ({{ openMRs.count }}) </span>
      </div>
      <svg
        class="w-6 h-6 transition-transform"
        :class="{ 'rotate-180': showOpenMRs }"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
      </svg>
    </button>
    <div v-show="showOpenMRs" class="space-y-4 mt-2">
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

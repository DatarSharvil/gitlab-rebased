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
import CapabilityNotice from '../components/CapabilityNotice.vue';
import {
  asAxisRows,
  axisTooltip,
  categoryAxis,
  foreground,
  gradientAreaSeries,
  legend,
  toolbox,
  tooltipShell,
} from '../components/charts';
import { useDarkMode } from '../components/composables/useDarkMode';
import { useShowing } from '../components/composables/useShowing';
import SegmentedControl from '../components/SegmentedControl.vue';
import ToggleSwitch from '../components/ToggleSwitch.vue';
import { busiestMilestone } from '../figures/milestones';
import { type EpicBuckets, type IssueBuckets, itemised, population } from '../projections/population';
import IssueList from './IssueList.vue';
import {
  type Assignment,
  assignedTo,
  type ItemMetric,
  milestoneItemTotals,
  monthlyItemTotals,
  mostCommented,
  weightItemTotals,
} from './issueEpicTrends';

const props = defineProps<{
  instanceUrl: string;
  issues: Issues;
  epics: Epics;
  capabilities: RunCapabilities;
}>();

use([CanvasRenderer, LineChart, TooltipComponent, GridComponent, LegendComponent, DataZoomComponent, ToolboxComponent]);

const isDark = useDarkMode();

type Counted = { createdAt: string; commentCount: number };
type Listed = { title: string; webUrl: string };

type PublicIssue = Counted &
  Listed & {
    issueTypes: Assignment[];
    milestone: string | null;
    weight: number | null;
    authorUsername: string;
    commentCounts: { numberOfComments: number }[];
  };
type PrivateIssue = Counted & { issueTypes: Assignment[]; milestone: string | null; weight: number | null };
type PublicEpic = Counted & Listed & { epicTypes: Assignment[] };
type PrivateEpic = Counted & { epicTypes: Assignment[] };

type Issues = IssueBuckets<PublicIssue, PrivateIssue>;
type Epics = EpicBuckets<PublicEpic, PrivateEpic>;
type Item = PublicIssue | PrivateIssue | PublicEpic | PrivateEpic;

const ITEM_TYPES = [
  { value: 'issues', label: 'Issues' },
  { value: 'epics', label: 'Epics' },
] as const;

const VIEW_MODES = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'milestone', label: 'By Milestone' },
  { value: 'weight', label: 'By Weight' },
] as const;

const METRIC_MODES = [
  { value: 'count', label: 'Item Count' },
  { value: 'comments', label: 'Comment Count' },
] as const;

const viewMode = ref<'monthly' | 'milestone' | 'weight'>('monthly');
const unavailable = computed<keyof RunCapabilities | null>(() => {
  if (itemType.value === 'epics' && !props.capabilities.epics) return 'epics';
  if (viewMode.value === 'weight' && !props.capabilities.issueWeight) return 'issueWeight';
  return null;
});

const assignedSeriesMissing = computed(() => itemType.value === 'epics' && !props.capabilities.assignedEpics);

const withoutMissingAssigned = <T extends { name: string }>(series: T[]): T[] =>
  assignedSeriesMissing.value ? series.filter((entry) => entry.name !== 'Assigned') : series;
const metricMode = ref<ItemMetric>('count');
const itemType = ref<'issues' | 'epics'>('issues');
const showDataLabels = ref(false);
const showItemsWithoutMilestone = ref(false);

const showing = useShowing();
const { includePrivate } = showing;

const currentFamily = computed(() => (itemType.value === 'issues' ? props.issues : props.epics));

const hasPrivateItems = computed(() => showing.offered(currentFamily.value));

const itemsFor = (assignment: Assignment): Item[] => {
  // Inference cannot see through the union of the two families into a bucket pair, so these are named.
  const source: Item[] = showing.of<PublicIssue | PublicEpic, PrivateIssue | PrivateEpic>(currentFamily.value);

  return assignedTo(source, assignment);
};

const bySeries = <Series,>(reading: (items: Item[]) => Series) => ({
  assigned: reading(itemsFor('Assigned')),
  authored: reading(itemsFor('Authored')),
});

const monthlyData = computed(() => bySeries((items) => monthlyItemTotals(items, metricMode.value)));

const milestoneData = computed(() => bySeries((items) => milestoneItemTotals(items, metricMode.value)));

const weightData = computed(() => bySeries((items) => weightItemTotals(items, metricMode.value)));

const itemsWithoutMilestone = computed(() => {
  const withoutMilestone = (assignment: Assignment) => {
    const keep = (item: PublicIssue | PrivateIssue) => !item.milestone && item.issueTypes.includes(assignment);
    const issues = itemType.value === 'issues';
    const listed = issues ? itemised(props.issues).filter(keep) : [];
    const redacted = issues ? props.issues.privateIssues.filter(keep) : [];
    const count = population({ publicIssues: listed, privateIssues: redacted }).length;
    return { itemised: listed, redacted, count };
  };

  const assigned = withoutMilestone('Assigned');
  const authored = withoutMilestone('Authored');

  return { assigned, authored, count: assigned.count + authored.count };
});

const foreColor = computed(() => foreground('chrome', isDark.value));

const seriesColours: Record<string, string> = { Assigned: '#3B82F6', Authored: '#10B981' };

const areaSeries = (series: { name: string; data: number[] }[]) =>
  series.map(({ name, data }) =>
    gradientAreaSeries({
      name,
      colour: seriesColours[name],
      data,
      fade: ['b3', '4d'],
      showLabel: showDataLabels.value,
      labelColour: foreColor.value,
    }),
  );

const baseChartOption = computed<EChartsOption>(() => ({
  textStyle: { color: foreColor.value },
  toolbox: toolbox({ colour: foreColor.value, zoomAxis: 'x' }),
  dataZoom: [{ type: 'inside' }, { type: 'slider', bottom: 44 }],
  tooltip: {
    trigger: 'axis',
    ...tooltipShell(isDark.value),
    formatter: (params) =>
      axisTooltip(asAxisRows(params), (value) =>
        metricMode.value === 'count' ? Number(value).toFixed(0) : `${Number(value).toLocaleString()} comments`,
      ),
  },
  legend: legend({ colour: foreColor.value }),
  yAxis: {
    type: 'value',
    name: metricMode.value === 'count' ? `Number of ${itemType.value}` : 'Comment Count',
    nameLocation: 'middle' as const,
    nameGap: 48,
    axisLabel: { color: foreColor.value },
  },
}));

const truncateMilestone = (milestone: string) => {
  if (milestone.length > 10) {
    return `${milestone.substring(0, 10)}...`;
  }
  return milestone;
};

const monthlyChartOption = computed<EChartsOption>(() => ({
  ...baseChartOption.value,
  grid: { left: 58, right: '4%', bottom: 96, top: '8%', containLabel: true },
  xAxis: categoryAxis({
    data: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    name: 'Month',
    rotate: false,
    colour: foreColor.value,
  }),
  series: areaSeries(monthlySeriesData.value),
}));

const milestoneChartOption = computed<EChartsOption>(() => ({
  ...baseChartOption.value,
  grid: { left: 58, right: '4%', bottom: 110, top: '8%', containLabel: true },
  xAxis: categoryAxis({
    data: Array.from(
      new Set([
        ...milestoneData.value.assigned.map(([m]) => truncateMilestone(m)),
        ...milestoneData.value.authored.map(([m]) => truncateMilestone(m)),
      ]),
    ),
    name: 'Milestone',
    rotate: true,
    colour: foreColor.value,
  }),
  series: areaSeries(milestoneSeriesData.value),
}));

const weightChartOption = computed<EChartsOption>(() => ({
  ...baseChartOption.value,
  grid: { left: 58, right: '4%', bottom: 110, top: '8%', containLabel: true },
  xAxis: categoryAxis({
    data: Array.from(
      new Set([
        ...weightData.value.assigned.map(([w]) => w.toString()),
        ...weightData.value.authored.map(([w]) => w.toString()),
      ]),
    ),
    name: 'Weight',
    rotate: true,
    colour: foreColor.value,
  }),
  series: areaSeries(weightSeriesData.value),
}));

const monthlySeriesData = computed(() =>
  withoutMissingAssigned([
    {
      name: 'Assigned',
      data: monthlyData.value.assigned,
    },
    {
      name: 'Authored',
      data: monthlyData.value.authored,
    },
  ]),
);

const milestoneSeriesData = computed(() => {
  const allMilestones = Array.from(
    new Set([...milestoneData.value.assigned.map(([m]) => m), ...milestoneData.value.authored.map(([m]) => m)]),
  );

  return withoutMissingAssigned([
    {
      name: 'Assigned',
      data: allMilestones.map((milestone) => milestoneData.value.assigned.find(([m]) => m === milestone)?.[1] || 0),
    },
    {
      name: 'Authored',
      data: allMilestones.map((milestone) => milestoneData.value.authored.find(([m]) => m === milestone)?.[1] || 0),
    },
  ]);
});

const weightSeriesData = computed(() => {
  const allWeights = Array.from(
    new Set([...weightData.value.assigned.map(([w]) => w), ...weightData.value.authored.map(([w]) => w)]),
  );

  return withoutMissingAssigned([
    {
      name: 'Assigned',
      data: allWeights.map((weight) => weightData.value.assigned.find(([w]) => w === weight)?.[1] || 0),
    },
    {
      name: 'Authored',
      data: allWeights.map((weight) => weightData.value.authored.find(([w]) => w === weight)?.[1] || 0),
    },
  ]);
});

const milestoneWithMostItems = computed(() => busiestMilestone(milestoneData.value.assigned));

const issueWithMostComments = computed(() => mostCommented(itemised(props.issues)));

const epicWithMostComments = computed(() => mostCommented(itemised(props.epics)));
</script>

<template>
  <div class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800">
    <div class="flex flex-col gap-4 mb-6">
      <h2 class="text-2xl font-bold text-neutral-900 dark:text-white">
        {{ itemType === 'issues' ? 'Issue' : 'Epic' }} Trends
      </h2>
      <div class="flex flex-wrap gap-4">
        <SegmentedControl v-model="itemType" :options="ITEM_TYPES" />

        <SegmentedControl v-model="viewMode" :options="VIEW_MODES" />

        <SegmentedControl v-model="metricMode" :options="METRIC_MODES" />

        <ToggleSwitch v-model="showDataLabels" label="Show Labels" />

        <ToggleSwitch v-if="hasPrivateItems" v-model="includePrivate" label="Include Private" />
      </div>
    </div>

    <CapabilityNotice v-if="unavailable" :capability="unavailable" class="h-[400px]" />
    <template v-else>
      <CapabilityNotice v-if="assignedSeriesMissing" capability="assignedEpics" layout="inline" class="mb-2" />
      <div class="h-[400px]">
        <VChart v-if="viewMode === 'monthly'" :option="monthlyChartOption" autoresize class="w-full h-full" />
        <VChart v-else-if="viewMode === 'milestone'" :option="milestoneChartOption" autoresize class="w-full h-full" />
        <VChart v-else :option="weightChartOption" autoresize class="w-full h-full" />
      </div>
    </template>
    <div v-if="!unavailable" class="mt-2 text-sm text-neutral-600 dark:text-neutral-400 flex flex-col gap-2">
      <p>
        This chart shows the
        {{ metricMode === 'count' ? `number of ${itemType}` : 'number of comments' }}
        created over time, categorized by your role (assigned or authored).
      </p>
      <p v-if="itemType === 'issues' && viewMode === 'milestone'">
        You created the most issues in the
        <span class="font-bold">
          {{ milestoneWithMostItems[0] }}
        </span>
        milestone with
        <span class="font-bold">
          {{ milestoneWithMostItems[1] }}
        </span>
        items.
      </p>
      <p v-if="itemType === 'issues'">
        Your hottest issue was
        <span class="font-bold">
          <a
            :href="issueWithMostComments[0]?.webUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="text-blue-500 hover:text-blue-600"
            >{{ issueWithMostComments[0]?.title }}</a
          >
        </span>
        with
        <span class="font-bold">
          {{ issueWithMostComments[1] }}
        </span>
        comments.
      </p>
      <p v-if="itemType === 'epics'">
        Your hottest epic was
        <span class="font-bold">
          <a
            :href="epicWithMostComments[0]?.webUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="text-blue-500 hover:text-blue-600"
            >{{ epicWithMostComments[0]?.title }}</a
          >
        </span>
        with
        <span class="font-bold">
          {{ epicWithMostComments[1] }}
        </span>
        comments.
      </p>
    </div>

    <div v-if="viewMode === 'milestone' && !unavailable" class="mt-8 space-y-4">
      <button
        v-if="itemsWithoutMilestone.count"
        type="button"
        class="flex items-center justify-between w-full text-lg font-semibold text-neutral-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400"
        @click="showItemsWithoutMilestone = !showItemsWithoutMilestone"
      >
        <div class="flex flex-row">
          <span>{{ itemType === 'issues' ? 'Issues' : 'Epics' }} Without Milestone</span>
          <span class="text-neutral-500 dark:text-neutral-400 ml-2"> ({{ itemsWithoutMilestone.count }}) </span>
        </div>
        <svg
          aria-hidden="true"
          class="w-6 h-6 transition-transform"
          :class="{ 'rotate-180': showItemsWithoutMilestone }"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
    </div>

    <div v-show="showItemsWithoutMilestone" class="space-y-4">
      <IssueList
        v-if="itemsWithoutMilestone.assigned.count"
        title="Assigned Issues Without Milestone"
        :instance-url="props.instanceUrl"
        :issues="itemsWithoutMilestone.assigned.itemised"
        :private-issues="itemsWithoutMilestone.assigned.redacted"
      />
      <IssueList
        v-if="itemsWithoutMilestone.authored.count"
        title="Authored Issues Without Milestone"
        :instance-url="props.instanceUrl"
        :issues="itemsWithoutMilestone.authored.itemised"
        :private-issues="itemsWithoutMilestone.authored.redacted"
      />
    </div>
  </div>
</template>

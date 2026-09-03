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
import { createPinia } from 'pinia';
import { computed, onMounted, ref } from 'vue';
import VChart from 'vue-echarts';
import type { z } from 'zod';
import type { epicsSchema, publicEpicSchema } from '../../node/epics/epics_etl';
import type { issuesSchema, publicIssueSchema } from '../../node/issues/issue_etl';
import type { RunCapabilities } from '../../shared/capabilities';
import CapabilityNotice from '../CapabilityNotice.vue';
import { asAxisRows, axisTooltip, categoryAxis, gradientAreaSeries } from '../charts';
import IssueList from '../IssueList.vue';
import { useDarkModeStore } from '../stores/darkMode';

use([CanvasRenderer, LineChart, TooltipComponent, GridComponent, LegendComponent, DataZoomComponent, ToolboxComponent]);

const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
onMounted(() => {
  darkModeStore.init();
});

type Issues = z.infer<typeof issuesSchema>;
type Epics = z.infer<typeof epicsSchema>;
type PublicIssue = z.infer<typeof publicIssueSchema>;
type PublicEpic = z.infer<typeof publicEpicSchema>;
type Issue = PublicIssue | Issues['privateIssues'][number];
type Epic = PublicEpic | Epics['privateEpics'][number];
type Item = Issue | Epic;

const props = defineProps<{
  instanceUrl: string;
  issues: Issues;
  epics: Epics;
  capabilities: RunCapabilities;
}>();

const viewMode = ref<'monthly' | 'milestone' | 'weight'>('monthly');
const unavailable = computed<keyof RunCapabilities | null>(() => {
  if (itemType.value === 'epics' && !props.capabilities.epics) return 'epics';
  if (viewMode.value === 'weight' && !props.capabilities.issueWeight) return 'issueWeight';
  return null;
});

// The authored half of the run still arrives, so the chart is drawn without the series rather
// than replaced by a notice. Plotting the series anyway would draw a flat zero, which reads as
// "you were assigned none" rather than "this run could not ask".
const assignedSeriesMissing = computed(() => itemType.value === 'epics' && !props.capabilities.assignedEpics);

const withoutMissingAssigned = <T extends { name: string }>(series: T[]): T[] =>
  assignedSeriesMissing.value ? series.filter((entry) => entry.name !== 'Assigned') : series;
const metricMode = ref<'count' | 'lines'>('count');
const itemType = ref<'issues' | 'epics'>('issues');
const includePrivate = ref(false);
const showDataLabels = ref(false);
const showItemsWithoutMilestone = ref(false);

const hasPrivateItems = computed(() => {
  if (itemType.value === 'issues') {
    return props.issues.privateIssues.length > 0;
  }
  return props.epics.privateEpics.length > 0;
});

const processMonthlyData = (
  items: Issues | Epics,
  mode: 'count' | 'lines',
  includePrivate: boolean,
  assignmentType: 'Assigned' | 'Authored',
) => {
  const monthlyData = new Array(12).fill(0);
  const itemsToProcess = itemsForAssignment(items, includePrivate, assignmentType);

  for (const item of itemsToProcess) {
    const month = new Date(item.createdAt).getMonth();
    if (mode === 'count') {
      monthlyData[month]++;
    } else {
      monthlyData[month] += item.commentCount;
    }
  }
  return monthlyData;
};

const processMilestoneData = (
  items: Issues | Epics,
  mode: 'count' | 'lines',
  includePrivate: boolean,
  assignmentType: 'Assigned' | 'Authored',
) => {
  const milestoneMap = new Map<string, number>();
  const itemsToProcess = itemsForAssignment(items, includePrivate, assignmentType);

  for (const item of itemsToProcess) {
    if ('milestone' in item && item.milestone) {
      const currentValue = milestoneMap.get(item.milestone) || 0;
      milestoneMap.set(item.milestone, currentValue + (mode === 'count' ? 1 : item.commentCount));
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

const processWeightData = (
  items: Issues | Epics,
  mode: 'count' | 'lines',
  includePrivate: boolean,
  assignmentType: 'Assigned' | 'Authored',
) => {
  const weightMap = new Map<number, number>();
  const itemsToProcess = itemsForAssignment(items, includePrivate, assignmentType);

  for (const item of itemsToProcess) {
    if ('weight' in item && item.weight !== null) {
      const currentValue = weightMap.get(item.weight) || 0;
      weightMap.set(item.weight, currentValue + (mode === 'count' ? 1 : item.commentCount));
    }
  }
  return Array.from(weightMap.entries()).sort((a, b) => a[0] - b[0]);
};

function isIssue(item: Item): item is Issue {
  return 'issueTypes' in item;
}

function isEpic(item: Item): item is Epic {
  return 'epicTypes' in item;
}

const filterByAssignmentType = (items: Item[], assignmentType: 'Assigned' | 'Authored') => {
  const newItems: Item[] = [];
  for (const item of items) {
    if (isIssue(item) && item.issueTypes.includes(assignmentType)) {
      newItems.push(item);
    }
    if (isEpic(item) && item.epicTypes.includes(assignmentType)) {
      newItems.push(item);
    }
  }
  return newItems;
};

const itemsForAssignment = (
  items: Issues | Epics,
  includePrivate: boolean,
  assignmentType: 'Assigned' | 'Authored',
): Item[] => {
  const source: Item[] =
    'publicIssues' in items
      ? [...items.publicIssues, ...(includePrivate ? items.privateIssues : [])]
      : [...items.publicEpics, ...(includePrivate ? items.privateEpics : [])];
  return filterByAssignmentType(source, assignmentType);
};

const monthlyData = computed(() => {
  if (itemType.value === 'issues') {
    return {
      assigned: processMonthlyData(props.issues, metricMode.value, includePrivate.value, 'Assigned'),
      authored: processMonthlyData(props.issues, metricMode.value, includePrivate.value, 'Authored'),
    };
  }
  return {
    assigned: processMonthlyData(props.epics, metricMode.value, includePrivate.value, 'Assigned'),
    authored: processMonthlyData(props.epics, metricMode.value, includePrivate.value, 'Authored'),
  };
});

const milestoneData = computed(() => {
  if (itemType.value === 'issues') {
    return {
      assigned: processMilestoneData(props.issues, metricMode.value, includePrivate.value, 'Assigned'),
      authored: processMilestoneData(props.issues, metricMode.value, includePrivate.value, 'Authored'),
    };
  }
  return {
    assigned: processMilestoneData(props.epics, metricMode.value, includePrivate.value, 'Assigned'),
    authored: processMilestoneData(props.epics, metricMode.value, includePrivate.value, 'Authored'),
  };
});

const weightData = computed(() => {
  if (itemType.value === 'issues') {
    return {
      assigned: processWeightData(props.issues, metricMode.value, includePrivate.value, 'Assigned'),
      authored: processWeightData(props.issues, metricMode.value, includePrivate.value, 'Authored'),
    };
  }
  return {
    assigned: processWeightData(props.epics, metricMode.value, includePrivate.value, 'Assigned'),
    authored: processWeightData(props.epics, metricMode.value, includePrivate.value, 'Authored'),
  };
});

const itemsWithoutMilestone = computed(() => {
  if (itemType.value === 'issues') {
    const itemsWithoutMilestone = {
      publicAssigned: props.issues.publicIssues.filter(
        (item) => !item.milestone && item.issueTypes.includes('Assigned'),
      ),
      privateAssigned: props.issues.privateIssues.filter(
        (item) => !item.milestone && item.issueTypes.includes('Assigned'),
      ),
      publicAuthored: props.issues.publicIssues.filter(
        (item) => !item.milestone && item.issueTypes.includes('Authored'),
      ),
      privateAuthored: props.issues.privateIssues.filter(
        (item) => !item.milestone && item.issueTypes.includes('Authored'),
      ),
    };
    return {
      itemsWithoutMilestone,
      hasItemsWithoutMilestone: Object.values(itemsWithoutMilestone).some((items) => items.length > 0),
    };
  }
  return {
    itemsWithoutMilestone: {
      publicAssigned: [],
      privateAssigned: [],
      publicAuthored: [],
      privateAuthored: [],
    },
    hasItemsWithoutMilestone: false,
  };
});

const foreColor = computed(() => (darkModeStore.isDark ? '#e5e7eb' : '#1f2937'));

// Keyed by name, not position: the assigned series is dropped when the run could not collect it,
// and a colour taken by index would then hand its blue to the authored one.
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
  toolbox: {
    feature: { dataZoom: { yAxisIndex: 'none' }, restore: {}, saveAsImage: {} },
    iconStyle: { borderColor: foreColor.value },
  },
  dataZoom: [{ type: 'inside' }, { type: 'slider', bottom: 44 }],
  tooltip: {
    trigger: 'axis',
    backgroundColor: darkModeStore.isDark ? 'rgba(23, 23, 23, 0.95)' : 'rgba(255, 255, 255, 0.95)',
    borderColor: 'transparent',
    textStyle: { color: darkModeStore.isDark ? '#e5e5e5' : '#1f2937' },
    formatter: (params) =>
      axisTooltip(asAxisRows(params), (value) =>
        metricMode.value === 'count' ? Number(value).toFixed(0) : `${Number(value).toLocaleString()} comments`,
      ),
  },
  legend: { bottom: 0, textStyle: { color: foreColor.value } },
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

const milestoneWithMostItems = computed(() => {
  const milestoneWithMostItems = milestoneData.value.assigned.reduce<[string, number]>(
    (acc, curr) => {
      const [milestone, count] = curr;
      if (!acc.length || count > acc[1]) {
        return [milestone, count];
      }
      return acc;
    },
    ['', 0],
  );
  return milestoneWithMostItems;
});

const issueWithMostComments = computed(() => {
  const issueWithMostComments = props.issues.publicIssues.reduce<[PublicIssue | undefined, number]>(
    (acc, curr) => {
      const count = curr.commentCount;
      if (!acc.length || count > acc[1]) {
        return [curr, count];
      }
      return acc;
    },
    [undefined, 0],
  );
  return issueWithMostComments;
});

const epicWithMostComments = computed(() => {
  const epicWithMostComments = props.epics.publicEpics.reduce<[PublicEpic | undefined, number]>(
    (acc, curr) => {
      const count = curr.commentCount;
      if (!acc.length || count > acc[1]) {
        return [curr, count];
      }
      return acc;
    },
    [undefined, 0],
  );
  return epicWithMostComments;
});
</script>

<template>
  <div class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800">
    <div class="flex flex-col gap-4 mb-6">
      <h2 class="text-2xl font-bold text-neutral-900 dark:text-white">
        {{ itemType === 'issues' ? 'Issue' : 'Epic' }} Trends
      </h2>
      <div class="flex flex-wrap gap-4">
        <!-- Item Type Toggle -->
        <div class="flex gap-2">
          <button
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              itemType === 'issues'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="itemType = 'issues'"
          >
            Issues
          </button>
          <button
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              itemType === 'epics'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="itemType = 'epics'"
          >
            Epics
          </button>
        </div>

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
          <button
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              viewMode === 'weight'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="viewMode = 'weight'"
          >
            By Weight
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
            Item Count
          </button>
          <button
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              metricMode === 'lines'
                ? 'bg-blue-500 text-white'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="metricMode = 'lines'"
          >
            Comment Count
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
        <div v-if="hasPrivateItems" class="flex items-center">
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
        {{ metricMode === 'count' ? 'number of ' + itemType : 'number of comments' }}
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
          <a :href="issueWithMostComments[0]?.webUrl" target="_blank" class="text-blue-500 hover:text-blue-600">{{
            issueWithMostComments[0]?.title
          }}</a>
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
          <a :href="epicWithMostComments[0]?.webUrl" target="_blank" class="text-blue-500 hover:text-blue-600">{{
            epicWithMostComments[0]?.title
          }}</a>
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
        v-if="itemsWithoutMilestone.hasItemsWithoutMilestone"
        class="flex items-center justify-between w-full text-lg font-semibold text-neutral-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400"
        @click="showItemsWithoutMilestone = !showItemsWithoutMilestone"
      >
        <div class="flex flex-row">
          <span>{{ itemType === 'issues' ? 'Issues' : 'Epics' }} Without Milestone</span>
          <span class="text-neutral-500 dark:text-neutral-400 ml-2">
            ({{
              itemsWithoutMilestone.itemsWithoutMilestone.publicAssigned?.length +
              itemsWithoutMilestone.itemsWithoutMilestone.privateAssigned?.length +
              itemsWithoutMilestone.itemsWithoutMilestone.publicAuthored?.length +
              itemsWithoutMilestone.itemsWithoutMilestone.privateAuthored?.length
            }})
          </span>
        </div>
        <svg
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
        v-if="
          itemsWithoutMilestone.itemsWithoutMilestone.publicAssigned.length ||
          itemsWithoutMilestone.itemsWithoutMilestone.privateAssigned.length
        "
        title="Assigned Issues Without Milestone"
        :instance-url="props.instanceUrl"
        :issues="itemsWithoutMilestone.itemsWithoutMilestone.publicAssigned"
        :private-issues="itemsWithoutMilestone.itemsWithoutMilestone.privateAssigned"
      />
      <IssueList
        v-if="
          itemsWithoutMilestone.itemsWithoutMilestone.publicAuthored.length ||
          itemsWithoutMilestone.itemsWithoutMilestone.privateAuthored.length
        "
        title="Authored Issues Without Milestone"
        :instance-url="props.instanceUrl"
        :issues="itemsWithoutMilestone.itemsWithoutMilestone.publicAuthored"
        :private-issues="itemsWithoutMilestone.itemsWithoutMilestone.privateAuthored"
      />
    </div>
  </div>
</template>

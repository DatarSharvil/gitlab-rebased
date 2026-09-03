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
import type { mergeRequestsSchema } from '../../node/merge_request/merge_request_etl';
import type { RunCapabilities } from '../../shared/capabilities';
import CapabilityNotice from '../CapabilityNotice.vue';
import { asAxisRows, axisTooltip, categoryAxis, gradientAreaSeries } from '../charts';
import { useDarkModeStore } from '../stores/darkMode';
import { projectLabels } from '../utils';

use([CanvasRenderer, LineChart, TooltipComponent, GridComponent, LegendComponent, DataZoomComponent, ToolboxComponent]);

type ChartValue = number | [string | number, number];

const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
onMounted(() => {
  darkModeStore.init();
});

type MergeRequests = z.infer<typeof mergeRequestsSchema>;

type MergeRequest = z.infer<typeof mergeRequestsSchema>['publicMergeRequests'][number];

const props = defineProps<{
  authoredMergeRequests: MergeRequests;
  reviewedMergeRequests: MergeRequests;
  assignedMergeRequests: MergeRequests;
  capabilities: RunCapabilities;
}>();

const viewMode = ref<'daily' | 'milestone'>('daily');
const showDataLabels = ref(false);
const selectedProject = ref<string>('all');
const selectedType = ref<'authored' | 'reviewed' | 'assigned'>('authored');

const currentMRs = computed(() => {
  const statsMap = {
    assigned: props.assignedMergeRequests,
    reviewed: props.reviewedMergeRequests,
    authored: props.authoredMergeRequests,
  };
  return statsMap[selectedType.value];
});

const projectOptions = computed(() => {
  const options = new Set<string>();
  options.add('all');

  for (const mr of currentMRs.value.publicMergeRequests) {
    options.add(mr.projectFullPath);
  }

  return Array.from(options).sort();
});

const labelFor = computed(() => projectLabels(projectOptions.value));

const processDailyData = (mrs: MergeRequest[]) => {
  const filteredMRs =
    selectedProject.value === 'all' ? mrs : mrs.filter((mr) => mr.projectFullPath === selectedProject.value);

  const dateMap = new Map<string, { additions: number; deletions: number }>();

  for (const mr of filteredMRs) {
    const date = mr.mergedAt ? new Date(mr.mergedAt).toISOString().split('T')[0] : '';
    if (!date) continue; // Skip empty dates

    const current = dateMap.get(date) || { additions: 0, deletions: 0 };
    dateMap.set(date, {
      additions: current.additions + mr.totalLinesAdded,
      deletions: current.deletions + mr.totalLinesDeleted,
    });
  }

  const sortedDates = Array.from(dateMap.keys())
    .filter((date) => date) // Filter out any empty dates
    .sort();

  return {
    dates: sortedDates,
    series: [
      {
        name: 'Additions',
        data: sortedDates
          .map((date) => ({
            x: date,
            y: dateMap.get(date)?.additions || 0,
          }))
          .filter((item) => item.x && item.y !== null && item.y !== undefined),
      },
      {
        name: 'Deletions',
        data: sortedDates
          .map((date) => ({
            x: date,
            y: -(dateMap.get(date)?.deletions || 0),
          }))
          .filter((item) => item.x && item.y !== null && item.y !== undefined),
      },
    ],
  };
};

const processMilestoneData = (mrs: MergeRequest[]) => {
  const filteredMRs =
    selectedProject.value === 'all' ? mrs : mrs.filter((mr) => mr.projectFullPath === selectedProject.value);

  const milestoneMap = new Map<string, { additions: number; deletions: number }>();

  for (const mr of filteredMRs) {
    if (!mr.milestone) continue; // Skip empty milestones

    const current = milestoneMap.get(mr.milestone) || {
      additions: 0,
      deletions: 0,
    };
    milestoneMap.set(mr.milestone, {
      additions: current.additions + mr.totalLinesAdded,
      deletions: current.deletions + mr.totalLinesDeleted,
    });
  }

  const sortedMilestones = Array.from(milestoneMap.keys())
    .filter((milestone) => milestone) // Filter out any empty milestones
    .sort((a, b) => {
      const numA = Number.parseInt(a, 10);
      const numB = Number.parseInt(b, 10);
      if (!Number.isNaN(numA) && !Number.isNaN(numB)) {
        return numA - numB;
      }
      return a.localeCompare(b);
    });

  return {
    milestones: sortedMilestones,
    series: [
      {
        name: 'Additions',
        data: sortedMilestones
          .map((milestone) => ({
            x: milestone,
            y: milestoneMap.get(milestone)?.additions || 0,
          }))
          .filter((item) => item.x && item.y !== null && item.y !== undefined),
      },
      {
        name: 'Deletions',
        data: sortedMilestones
          .map((milestone) => ({
            x: milestone,
            y: -(milestoneMap.get(milestone)?.deletions || 0),
          }))
          .filter((item) => item.x && item.y !== null && item.y !== undefined),
      },
    ],
  };
};

const dailyData = computed(() => processDailyData(currentMRs.value.publicMergeRequests));
const milestoneData = computed(() => processMilestoneData(currentMRs.value.publicMergeRequests));

const foreColor = computed(() => (darkModeStore.isDark ? '#e5e7eb' : '#1f2937'));

const areaSeries = (name: string, colour: string, data: ChartValue[]) =>
  gradientAreaSeries({
    name,
    colour,
    data,
    fade: ['99', '1a'],
    showLabel: showDataLabels.value,
    labelColour: foreColor.value,
    labelFormatter: ({ value }) => String(Math.abs(Array.isArray(value) ? Number(value[1]) : Number(value))),
  });

const baseChartOption = computed<EChartsOption>(() => ({
  textStyle: { color: foreColor.value },
  toolbox: { feature: { dataZoom: { yAxisIndex: 'none' }, restore: {} }, iconStyle: { borderColor: foreColor.value } },
  dataZoom: [{ type: 'inside' }, { type: 'slider', bottom: 44 }],
  tooltip: {
    trigger: 'axis',
    backgroundColor: darkModeStore.isDark ? 'rgba(23, 23, 23, 0.95)' : 'rgba(255, 255, 255, 0.95)',
    borderColor: 'transparent',
    textStyle: { color: darkModeStore.isDark ? '#e5e5e5' : '#1f2937' },
    formatter: (params) =>
      axisTooltip(
        asAxisRows(params),
        (value) => `${Math.abs(Array.isArray(value) ? Number(value[1]) : Number(value))} lines`,
      ),
  },
  legend: { bottom: 0, textStyle: { color: foreColor.value } },
  yAxis: {
    type: 'value',
    name: 'Lines of Code',
    nameLocation: 'middle' as const,
    nameGap: 46,
    axisLabel: { color: foreColor.value, formatter: (value: number) => String(Math.abs(value)) },
  },
}));

const dailyChartOption = computed<EChartsOption>(() => ({
  ...baseChartOption.value,
  grid: { left: 56, right: '4%', bottom: 96, top: '8%', containLabel: true },
  xAxis: {
    type: 'time',
    name: 'Date',
    nameLocation: 'middle' as const,
    nameGap: 28,
    axisLabel: { color: foreColor.value },
  },
  series: [
    areaSeries(
      'Additions',
      '#4ade80',
      dailyData.value.series[0].data.map((d) => [d.x, d.y] as ChartValue),
    ),
    areaSeries(
      'Deletions',
      '#ef4444',
      dailyData.value.series[1].data.map((d) => [d.x, d.y] as ChartValue),
    ),
  ],
}));

const milestoneChartOption = computed<EChartsOption>(() => ({
  ...baseChartOption.value,
  grid: { left: 56, right: '4%', bottom: 110, top: '8%', containLabel: true },
  xAxis: categoryAxis({
    data: milestoneData.value.milestones,
    name: 'Milestone',
    rotate: true,
    colour: foreColor.value,
  }),
  series: [
    areaSeries(
      'Additions',
      '#4ade80',
      milestoneData.value.series[0].data.map((d) => d.y),
    ),
    areaSeries(
      'Deletions',
      '#ef4444',
      milestoneData.value.series[1].data.map((d) => d.y),
    ),
  ],
}));

const mrsWithoutMilestone = computed(() => currentMRs.value.publicMergeRequests.filter((mr) => !mr.milestone));
</script>

<template>
  <div class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800">
    <div class="flex flex-col gap-4 mb-6">
      <h2 class="text-2xl font-bold text-neutral-900 dark:text-white">Code Impact Timeline</h2>
      <div v-if="capabilities.diffStats" class="flex flex-wrap gap-4 items-center">
        <!-- Project Filter -->
        <select
          v-model="selectedProject"
          class="bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg px-3 py-2 text-sm min-w-[120px] max-w-full sm:max-w-sm border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200"
        >
          <option v-for="option in projectOptions" :key="option" :value="option">
            {{ option === 'all' ? 'All Projects' : labelFor.get(option) }}
          </option>
        </select>

        <!-- MR Type Tabs -->
        <div class="flex rounded-lg bg-neutral-100 dark:bg-neutral-800 p-1">
          <button
            v-for="type in ['authored', 'reviewed', 'assigned']"
            :key="type"
            :class="[
              'px-4 py-2 text-sm font-medium rounded-md transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              selectedType === type
                ? 'bg-blue-500 text-white shadow-sm'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="selectedType = type as 'authored' | 'reviewed' | 'assigned'"
          >
            {{ type.charAt(0).toUpperCase() + type.slice(1) }}
          </button>
        </div>

        <!-- View Mode Toggle -->
        <div class="flex gap-2">
          <button
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              viewMode === 'daily'
                ? 'bg-blue-500 text-white shadow-sm'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="viewMode = 'daily'"
          >
            Daily
          </button>
          <button
            :class="[
              'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
              viewMode === 'milestone'
                ? 'bg-blue-500 text-white shadow-sm'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-700',
            ]"
            @click="viewMode = 'milestone'"
          >
            By Milestone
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
      </div>
    </div>
    <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" />
    <template v-else>
      <div class="h-[400px]">
        <VChart v-if="viewMode === 'daily'" :option="dailyChartOption" autoresize class="w-full h-full" />
        <VChart v-else :option="milestoneChartOption" autoresize class="w-full h-full" />
      </div>

      <div class="text-sm text-neutral-600 dark:text-neutral-400 mt-4">
        <p>
          This chart shows the lines of code added and removed over time. Green areas represent additions, while red
          areas represent deletions.
          {{
            viewMode === 'milestone'
              ? 'Grouped by milestone to show progress across project phases.'
              : 'Shown by date to track daily coding activity.'
          }}
        </p>
        <p v-if="viewMode === 'milestone' && mrsWithoutMilestone.length > 0" class="mt-2">
          Note: {{ mrsWithoutMilestone.length }} merge requests without milestones are not shown in the milestone view.
        </p>
      </div>
    </template>
  </div>
</template>

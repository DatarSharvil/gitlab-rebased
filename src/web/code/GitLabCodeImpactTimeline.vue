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
import { projectLabels } from '../components/utils';
import { dailyLines, milestoneLines, type TimelineMergeRequest, withoutMilestone } from './codeTimeline';
import { inProject, type ProjectPathRecord, projectFilterOptions } from './projectFilter';

use([CanvasRenderer, LineChart, TooltipComponent, GridComponent, LegendComponent, DataZoomComponent, ToolboxComponent]);

type ChartValue = number | [string | number, number];

const isDark = useDarkMode();

// A private merge request carries the day it merged and the milestone it was on, but not the path
// the filter above the chart is over, so the page hands over public merge requests alone.
const props = defineProps<{
  publicAuthoredMergeRequests: (TimelineMergeRequest & ProjectPathRecord)[];
  publicReviewedMergeRequests: (TimelineMergeRequest & ProjectPathRecord)[];
  publicAssignedMergeRequests: (TimelineMergeRequest & ProjectPathRecord)[];
  capabilities: RunCapabilities;
}>();

const viewMode = ref<'daily' | 'milestone'>('daily');
const showDataLabels = ref(false);
const selectedProject = ref<string>('all');
const selectedType = ref<'authored' | 'reviewed' | 'assigned'>('authored');

const currentMRs = computed(() => {
  const byType = {
    assigned: props.publicAssignedMergeRequests,
    reviewed: props.publicReviewedMergeRequests,
    authored: props.publicAuthoredMergeRequests,
  };
  return byType[selectedType.value];
});

const projectOptions = computed(() => projectFilterOptions(currentMRs.value));

const labelFor = computed(() => projectLabels(projectOptions.value));

const mergeRequests = computed(() => inProject(currentMRs.value, selectedProject.value));

const dailyData = computed(() => dailyLines(mergeRequests.value));
const milestoneData = computed(() => milestoneLines(mergeRequests.value));

const foreColor = computed(() => foreground('chrome', isDark.value));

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
  toolbox: toolbox({ colour: foreColor.value, zoomAxis: 'x', saveAsImage: false }),
  dataZoom: [{ type: 'inside' }, { type: 'slider', bottom: 44 }],
  tooltip: {
    trigger: 'axis',
    ...tooltipShell(isDark.value),
    formatter: (params) =>
      axisTooltip(
        asAxisRows(params),
        (value) => `${Math.abs(Array.isArray(value) ? Number(value[1]) : Number(value))} lines`,
      ),
  },
  legend: legend({ colour: foreColor.value }),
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
      dailyData.value.map((point) => [point.label, point.additions] as ChartValue),
    ),
    // Mirrored below the axis, which is this chart's reading of a count the module keeps positive.
    areaSeries(
      'Deletions',
      '#ef4444',
      dailyData.value.map((point) => [point.label, -point.deletions] as ChartValue),
    ),
  ],
}));

const milestoneChartOption = computed<EChartsOption>(() => ({
  ...baseChartOption.value,
  grid: { left: 56, right: '4%', bottom: 110, top: '8%', containLabel: true },
  xAxis: categoryAxis({
    data: milestoneData.value.map((point) => point.label),
    name: 'Milestone',
    rotate: true,
    colour: foreColor.value,
  }),
  series: [
    areaSeries(
      'Additions',
      '#4ade80',
      milestoneData.value.map((point) => point.additions),
    ),
    areaSeries(
      'Deletions',
      '#ef4444',
      milestoneData.value.map((point) => -point.deletions),
    ),
  ],
}));

const unmilestonedCount = computed(() => withoutMilestone(mergeRequests.value));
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
        <p v-if="viewMode === 'milestone' && unmilestonedCount > 0" class="mt-2">
          Note: {{ unmilestonedCount }} merge requests without milestones are not shown in the milestone view.
        </p>
      </div>
    </template>
  </div>
</template>

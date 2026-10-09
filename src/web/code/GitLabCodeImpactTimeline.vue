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
import SegmentedControl from '../components/SegmentedControl.vue';
import ToggleSwitch from '../components/ToggleSwitch.vue';
import { dailyLines, milestoneLines, type TimelineMergeRequest, withoutMilestone } from './codeTimeline';
import type { ProjectPathRecord } from './projectFilter';
import RoleProjectFilter from './RoleProjectFilter.vue';
import { useRoleAndProject } from './useRoleAndProject';

const props = defineProps<{
  publicAuthoredMergeRequests: (TimelineMergeRequest & ProjectPathRecord)[];
  publicReviewedMergeRequests: (TimelineMergeRequest & ProjectPathRecord)[];
  publicAssignedMergeRequests: (TimelineMergeRequest & ProjectPathRecord)[];
  capabilities: RunCapabilities;
}>();

use([CanvasRenderer, LineChart, TooltipComponent, GridComponent, LegendComponent, DataZoomComponent, ToolboxComponent]);

type ChartValue = number | [string | number, number];

const isDark = useDarkMode();

const VIEW_MODES = [
  { value: 'daily', label: 'Daily' },
  { value: 'milestone', label: 'By Milestone' },
] as const;

const viewMode = ref<'daily' | 'milestone'>('daily');
const showDataLabels = ref(false);

const { role, project, projectOptions, mergeRequests } = useRoleAndProject(() => ({
  assigned: props.publicAssignedMergeRequests,
  reviewed: props.publicReviewedMergeRequests,
  authored: props.publicAuthoredMergeRequests,
}));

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
        <RoleProjectFilter v-model:role="role" v-model:project="project" :project-options="projectOptions" />

        <SegmentedControl v-model="viewMode" :options="VIEW_MODES" />

        <ToggleSwitch v-model="showDataLabels" label="Show Labels" />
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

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
  gradientAreaSeries,
  legend,
  toolbox,
  tooltipShell,
} from '../components/charts';
import { useChartColors, useChartTheme } from '../components/composables/useChartColors';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import RebasedSegmentedControl from '../components/rebased/RebasedSegmentedControl.vue';
import RebasedToggle from '../components/rebased/RebasedToggle.vue';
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

const colors = useChartColors();
const theme = useChartTheme();

const VIEW_MODES = [
  { value: 'daily', text: 'Daily' },
  { value: 'milestone', text: 'By Milestone' },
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

const areaSeries = (name: string, color: string, data: ChartValue[]) =>
  gradientAreaSeries({
    name,
    color,
    data,
    fade: ['99', '1a'],
    showLabel: showDataLabels.value,
    labelColor: colors.value.text,
    labelFormatter: ({ value }) => String(Math.abs(Array.isArray(value) ? Number(value[1]) : Number(value))),
  });

const baseChartOption = computed<EChartsOption>(() => ({
  textStyle: { color: colors.value.text },
  toolbox: toolbox({ color: colors.value.icon, zoomAxis: 'x', saveAsImage: false }),
  dataZoom: [{ type: 'inside' }, { type: 'slider', bottom: 44 }],
  tooltip: {
    trigger: 'axis',
    ...tooltipShell(colors.value),
    formatter: (params) =>
      axisTooltip(
        asAxisRows(params),
        (value) => `${Math.abs(Array.isArray(value) ? Number(value[1]) : Number(value))} lines`,
      ),
  },
  legend: legend({ color: colors.value.axisText }),
  yAxis: {
    type: 'value',
    name: 'Lines of Code',
    nameLocation: 'middle' as const,
    nameGap: 46,
    axisLabel: { color: colors.value.axisText, formatter: (value: number) => String(Math.abs(value)) },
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
    axisLabel: { color: colors.value.axisText },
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
    color: colors.value.axisText,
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
  <RebasedCard>
    <div class="gl-flex gl-flex-col gl-gap-5 gl-mb-5">
      <h2 class="gl-heading-3 gl-mb-0">Code Impact Timeline</h2>
      <div v-if="capabilities.diffStats" class="gl-flex gl-flex-wrap gl-gap-5 gl-items-center">
        <RoleProjectFilter v-model:role="role" v-model:project="project" :project-options="projectOptions" />

        <RebasedSegmentedControl v-model="viewMode" :options="VIEW_MODES" />

        <RebasedToggle v-model="showDataLabels" label="Show Labels" />
      </div>
    </div>
    <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" />
    <template v-else>
      <div class="gl-h-48">
        <VChart
          v-if="viewMode === 'daily'"
          :theme="theme"
          :option="dailyChartOption"
          autoresize
          class="gl-w-full gl-h-full"
        />
        <VChart v-else :theme="theme" :option="milestoneChartOption" autoresize class="gl-w-full gl-h-full" />
      </div>

      <div class="gl-text-base gl-leading-20 gl-text-subtle gl-mt-5">
        <p>
          This chart shows the lines of code added and removed over time. Green areas represent additions, while red
          areas represent deletions.
          {{
            viewMode === 'milestone'
              ? 'Grouped by milestone to show progress across project phases.'
              : 'Shown by date to track daily coding activity.'
          }}
        </p>
        <p v-if="viewMode === 'milestone' && unmilestonedCount > 0" class="gl-mt-3">
          Note: {{ unmilestonedCount }} merge requests without milestones are not shown in the milestone view.
        </p>
      </div>
    </template>
  </RebasedCard>
</template>

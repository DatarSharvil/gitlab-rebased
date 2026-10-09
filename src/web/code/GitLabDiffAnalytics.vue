<script setup lang="ts">
import type { EChartsOption } from 'echarts';
import { BarChart } from 'echarts/charts';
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
import { asAxisRows, axisTooltip, foreground, legend, toolbox, tooltipShell } from '../components/charts';
import { useDarkMode } from '../components/composables/useDarkMode';
import CountUp from '../components/countup/CountUp.vue';
import ToggleSwitch from '../components/ToggleSwitch.vue';
import CalculationTooltip from './CalculationTooltip.vue';
import { diffImpact, languageShare } from './diffImpact';
import { type FileTypeSource, fileTypeTally } from './fileTypeTally';
import type { ProjectPathRecord } from './projectFilter';
import RoleProjectFilter from './RoleProjectFilter.vue';
import { useRoleAndProject } from './useRoleAndProject';

const props = defineProps<{
  publicAssignedMergeRequests: (FileTypeSource & ProjectPathRecord)[];
  publicAuthoredMergeRequests: (FileTypeSource & ProjectPathRecord)[];
  publicReviewedMergeRequests: (FileTypeSource & ProjectPathRecord)[];
  capabilities: RunCapabilities;
}>();

use([CanvasRenderer, BarChart, TooltipComponent, GridComponent, LegendComponent, DataZoomComponent, ToolboxComponent]);

const isDark = useDarkMode();

const showDataLabels = ref(false);

const { role, project, projectOptions, mergeRequests } = useRoleAndProject(() => ({
  assigned: props.publicAssignedMergeRequests,
  reviewed: props.publicReviewedMergeRequests,
  authored: props.publicAuthoredMergeRequests,
}));

const fileTypeStats = computed(() => fileTypeTally(mergeRequests.value));

const topFileTypes = computed(() => fileTypeStats.value.slice(0, 10));

const foreColor = computed(() => foreground('chrome', isDark.value));
const axisLabelColor = computed(() => foreground('axis', isDark.value));

const stackTotals = computed(() => topFileTypes.value.map((stat) => stat.total));

const fileTypeChartOption = computed<EChartsOption>(() => ({
  color: ['#4ade80', '#f87171'],
  textStyle: { color: foreColor.value },
  toolbox: toolbox({ colour: foreColor.value, zoomAxis: 'y' }),
  dataZoom: [{ type: 'inside', orient: 'vertical' }],
  tooltip: {
    trigger: 'axis',
    axisPointer: { type: 'shadow' },
    ...tooltipShell(isDark.value),
    formatter: (params) => axisTooltip(asAxisRows(params), (value) => Number(value).toLocaleString()),
  },
  legend: legend({ colour: axisLabelColor.value, place: 'top-left' }),
  grid: { left: '3%', right: '6%', bottom: '3%', top: 40, containLabel: true },
  xAxis: {
    type: 'value',
    axisLabel: { color: axisLabelColor.value, formatter: (val: number) => Number(val).toLocaleString() },
  },
  yAxis: {
    type: 'category',
    // echarts starts a category axis at the bottom; these are ranked, so the first is the top.
    inverse: true,
    data: topFileTypes.value.map((stat) => stat.language),
    axisLabel: { color: axisLabelColor.value },
  },
  series: [
    ...fileTypeChartSeries.value.map((series) => ({
      name: series.name,
      type: 'bar' as const,
      stack: 'lines',
      itemStyle: { borderRadius: 4, borderWidth: 1, borderColor: isDark.value ? '#262626' : '#fff' },
      data: series.data,
      label: {
        show: showDataLabels.value,
        color: isDark.value ? '#ffffff' : '#000000',
        formatter: ({ value }: { value: unknown }) => Number(value).toLocaleString(),
      },
    })),
    {
      type: 'bar' as const,
      stack: 'lines',
      silent: true,
      tooltip: { show: false },
      data: stackTotals.value.map(() => 0),
      itemStyle: { color: 'transparent' },
      label: {
        show: true,
        position: 'right',
        fontSize: 13,
        fontWeight: 900,
        color: isDark.value ? '#ffffff' : '#000000',
        formatter: ({ dataIndex }: { dataIndex: number }) => stackTotals.value[dataIndex].toLocaleString(),
      },
    },
  ],
}));

const fileTypeChartSeries = computed(() => [
  {
    name: 'Additions',
    data: topFileTypes.value.map((stat) => stat.additions),
  },
  {
    name: 'Deletions',
    data: topFileTypes.value.map((stat) => stat.deletions),
  },
]);

const totalImpact = computed(() => diffImpact(mergeRequests.value));

const languageBands = computed(() => languageShare(fileTypeStats.value));
</script>

<template>
  <div class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800">
    <div class="flex flex-col gap-4 mb-6">
      <h2 class="text-2xl font-bold text-neutral-900 dark:text-white">MR Diff Stats</h2>
      <div v-if="capabilities.diffStats" class="flex flex-wrap gap-4 items-center">
        <RoleProjectFilter v-model:role="role" v-model:project="project" :project-options="projectOptions" />

        <ToggleSwitch v-model="showDataLabels" label="Show Labels" />
      </div>
    </div>
    <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" />
    <template v-else>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div
          class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
        >
          <h3 class="text-sm text-neutral-600 dark:text-neutral-400">Total Changes</h3>
          <p class="mt-2 text-2xl font-bold dark:text-white flex justify-center items-center">
            <CountUp :end-val="totalImpact.total" :duration="2" />
            <span class="ml-1">lines</span>
          </p>
          <p class="text-sm text-neutral-600 dark:text-neutral-400">across {{ mergeRequests.length }} merge requests</p>
        </div>
        <div
          class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
        >
          <h3 class="text-sm text-neutral-600 dark:text-neutral-400">File Types</h3>
          <p class="mt-2 text-2xl font-bold dark:text-white flex justify-center items-center">
            <CountUp :end-val="fileTypeStats.length" :duration="2" />
          </p>
          <p class="text-sm text-neutral-600 dark:text-neutral-400">different file extensions</p>
        </div>
        <div
          class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
        >
          <h3 class="text-sm text-neutral-600 dark:text-neutral-400">Code Churn</h3>
          <p class="mt-2 text-2xl font-bold dark:text-white flex justify-center items-center">
            <CountUp :end-val="totalImpact.additionShare" :duration="2" :decimal-places="1" />
            <span class="ml-1">%</span>
            <CalculationTooltip
              title="Code Churn Ratio"
              methodology="Ratio of additions to total changes (additions + deletions). Higher percentages indicate more new code than removed code."
              source="https://swimm.io/learn/developer-experience/how-to-measure-code-churn-why-it-matters-and-4-ways-to-reduce-it#:~:text=The%20code%20churn%20rate%20is,code%20within%20that%20time%20frame."
            >
              ratio
            </CalculationTooltip>
          </p>
          <p class="text-sm text-neutral-600 dark:text-neutral-400">additions vs deletions</p>
        </div>
      </div>

      <div class="mb-8 p-4 bg-white dark:bg-neutral-900/50 rounded-lg">
        <h3 class="text-lg font-semibold mb-4 text-neutral-900 dark:text-white">Language Distribution</h3>
        <div class="mb-6 relative h-6 rounded-full overflow-hidden bg-neutral-200 dark:bg-neutral-800">
          <div
            v-for="(lang, index) in languageBands"
            :key="index"
            class="absolute h-full transition-all"
            :style="{ backgroundColor: lang.color, left: `${lang.offset}%`, width: `${lang.share}%` }"
            :title="`${lang.language}: ${lang.share.toFixed(1)}%`"
          ></div>
        </div>
        <div class="flex flex-wrap gap-3 mb-6">
          <div v-for="(lang, index) in languageBands.slice(0, 5)" :key="index" class="flex items-center gap-2 text-sm">
            <div class="w-2.5 h-2.5 rounded-full" :style="{ backgroundColor: lang.color }"></div>
            <span class="text-neutral-700 dark:text-neutral-300">{{ lang.language }} {{ lang.share.toFixed(1) }}%</span>
          </div>
          <div v-if="languageBands.length > 5" class="text-sm text-neutral-500 dark:text-neutral-400">
            + {{ languageBands.length - 5 }} more
          </div>
        </div>

        <div class="h-[350px]">
          <VChart :option="fileTypeChartOption" autoresize class="w-full h-full" />
        </div>
      </div>
    </template>
  </div>
</template>

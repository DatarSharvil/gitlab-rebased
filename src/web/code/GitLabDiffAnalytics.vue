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
  <div class="gl-p-6 gl-bg-default gl-rounded-xl gl-border-1 gl-border-default">
    <div class="gl-flex gl-flex-col gl-gap-5 gl-mb-6">
      <h2 class="gl-text-700-fixed gl-leading-32 gl-font-bold gl-text-strong">MR Diff Stats</h2>
      <div v-if="capabilities.diffStats" class="gl-flex gl-flex-wrap gl-gap-5 gl-items-center">
        <RoleProjectFilter v-model:role="role" v-model:project="project" :project-options="projectOptions" />

        <ToggleSwitch v-model="showDataLabels" label="Show Labels" />
      </div>
    </div>
    <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" />
    <template v-else>
      <div class="gl-grid gl-grid-cols-1 md:gl-grid-cols-3 gl-gap-5 gl-mb-7">
        <div
          class="gl-p-5 gl-bg-subtle gl-rounded-lg gl-text-center gl-border-1 gl-border-default hover:gl-border-strong hover:gl-shadow-lg hover:-gl-translate-y-2 gl-transition-all gl-duration-[300ms]"
        >
          <h3 class="gl-text-base gl-leading-20 gl-text-subtle">Total Changes</h3>
          <p
            class="gl-mt-3 gl-text-700-fixed gl-leading-32 gl-font-bold gl-text-strong gl-flex gl-justify-center gl-items-center"
          >
            <CountUp :end-val="totalImpact.total" :duration="2" />
            <span class="gl-ml-2">lines</span>
          </p>
          <p class="gl-text-base gl-leading-20 gl-text-subtle">across {{ mergeRequests.length }} merge requests</p>
        </div>
        <div
          class="gl-p-5 gl-bg-subtle gl-rounded-lg gl-text-center gl-border-1 gl-border-default hover:gl-border-strong hover:gl-shadow-lg hover:-gl-translate-y-2 gl-transition-all gl-duration-[300ms]"
        >
          <h3 class="gl-text-base gl-leading-20 gl-text-subtle">File Types</h3>
          <p
            class="gl-mt-3 gl-text-700-fixed gl-leading-32 gl-font-bold gl-text-strong gl-flex gl-justify-center gl-items-center"
          >
            <CountUp :end-val="fileTypeStats.length" :duration="2" />
          </p>
          <p class="gl-text-base gl-leading-20 gl-text-subtle">different file extensions</p>
        </div>
        <div
          class="gl-p-5 gl-bg-subtle gl-rounded-lg gl-text-center gl-border-1 gl-border-default hover:gl-border-strong hover:gl-shadow-lg hover:-gl-translate-y-2 gl-transition-all gl-duration-[300ms]"
        >
          <h3 class="gl-text-base gl-leading-20 gl-text-subtle">Code Churn</h3>
          <p
            class="gl-mt-3 gl-text-700-fixed gl-leading-32 gl-font-bold gl-text-strong gl-flex gl-justify-center gl-items-center"
          >
            <CountUp :end-val="totalImpact.additionShare" :duration="2" :decimal-places="1" />
            <span class="gl-ml-2">%</span>
            <CalculationTooltip
              title="Code Churn Ratio"
              methodology="Ratio of additions to total changes (additions + deletions). Higher percentages indicate more new code than removed code."
              source="https://swimm.io/learn/developer-experience/how-to-measure-code-churn-why-it-matters-and-4-ways-to-reduce-it#:~:text=The%20code%20churn%20rate%20is,code%20within%20that%20time%20frame."
            >
              ratio
            </CalculationTooltip>
          </p>
          <p class="gl-text-base gl-leading-20 gl-text-subtle">additions vs deletions</p>
        </div>
      </div>

      <div class="gl-mb-7 gl-p-5 gl-bg-subtle gl-rounded-lg">
        <h3 class="gl-text-500-fixed gl-leading-28 gl-font-bold gl-mb-5 gl-text-strong">Language Distribution</h3>
        <div class="gl-mb-6 gl-relative gl-h-6 gl-rounded-full gl-overflow-hidden gl-bg-strong">
          <div
            v-for="(lang, index) in languageBands"
            :key="index"
            class="gl-absolute gl-h-full gl-transition-all"
            :style="{ backgroundColor: lang.color, left: `${lang.offset}%`, width: `${lang.share}%` }"
            :title="`${lang.language}: ${lang.share.toFixed(1)}%`"
          ></div>
        </div>
        <div class="gl-flex gl-flex-wrap gl-gap-4 gl-mb-6">
          <div
            v-for="(lang, index) in languageBands.slice(0, 5)"
            :key="index"
            class="gl-flex gl-items-center gl-gap-3 gl-text-base gl-leading-20"
          >
            <div class="gl-w-3 gl-h-3 gl-rounded-full" :style="{ backgroundColor: lang.color }"></div>
            <span class="gl-text-default">{{ lang.language }} {{ lang.share.toFixed(1) }}%</span>
          </div>
          <div v-if="languageBands.length > 5" class="gl-text-base gl-leading-20 gl-text-subtle">
            + {{ languageBands.length - 5 }} more
          </div>
        </div>

        <div class="gl-h-48">
          <VChart :option="fileTypeChartOption" autoresize class="gl-w-full gl-h-full" />
        </div>
      </div>
    </template>
  </div>
</template>

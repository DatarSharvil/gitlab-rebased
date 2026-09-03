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
import { createPinia } from 'pinia';
import { computed, onMounted, ref } from 'vue';
import VChart from 'vue-echarts';
import type { z } from 'zod';
import type { mergeRequestsSchema } from '../../node/merge_request/merge_request_etl';
import type { RunCapabilities } from '../../shared/capabilities';
import { extensionOf } from '../../shared/fileExtension';
import CalculationTooltip from '../CalculationTooltip.vue';
import CapabilityNotice from '../CapabilityNotice.vue';
import { asAxisRows, axisTooltip } from '../charts';
import CountUp from '../countup/countup.vue';
import { useDarkModeStore } from '../stores/darkMode';
import { languageMap, languageName, projectLabels } from '../utils';

use([CanvasRenderer, BarChart, TooltipComponent, GridComponent, LegendComponent, DataZoomComponent, ToolboxComponent]);

const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
onMounted(() => {
  darkModeStore.init();
});

const props = defineProps<{
  assignedMRs: z.infer<typeof mergeRequestsSchema>;
  authoredMRs: z.infer<typeof mergeRequestsSchema>;
  reviewedMRs: z.infer<typeof mergeRequestsSchema>;
  capabilities: RunCapabilities;
}>();

const selectedType = ref<'authored' | 'reviewed' | 'assigned'>('authored');
const includePrivate = ref(false);
const showDataLabels = ref(false);
const selectedProject = ref<string>('all');

const currentStats = computed(() => {
  const statsMap = {
    assigned: props.assignedMRs,
    reviewed: props.reviewedMRs,
    authored: props.authoredMRs,
  };
  return statsMap[selectedType.value];
});

const mergeRequests = computed(() => {
  const stats = currentStats.value;
  const publicMRs =
    selectedProject.value === 'all'
      ? stats.publicMergeRequests
      : stats.publicMergeRequests.filter((mr) => mr.projectFullPath === selectedProject.value);

  const privateMRs = selectedProject.value === 'all' && includePrivate.value ? stats.privateMergeRequests : [];

  return [...publicMRs, ...privateMRs];
});

const projectOptions = computed(() => {
  const options = new Set<string>();
  options.add('all');

  for (const mr of currentStats.value.publicMergeRequests) {
    options.add(mr.projectFullPath);
  }

  return Array.from(options).sort();
});

const labelFor = computed(() => projectLabels(projectOptions.value));

const fileTypeStats = computed(() => {
  const stats = new Map<string, { count: number; additions: number; deletions: number }>();

  for (const mr of mergeRequests.value) {
    if (mr.private) continue;
    for (const fileType of mr.fileTypeCounts) {
      const current = stats.get(fileType.extension) ?? {
        count: 0,
        additions: 0,
        deletions: 0,
      };
      stats.set(fileType.extension, current);
      current.count += fileType.count;

      for (const diff of mr.diffStats) {
        if (extensionOf(diff.path) === fileType.extension) {
          current.additions += diff.additions;
          current.deletions += diff.deletions;
        }
      }
    }
  }

  return Array.from(stats.entries())
    .map(([ext, data]) => ({
      extension: ext,
      ...data,
      language: languageName(ext),
      color: languageMap[ext]?.color || '#808080',
    }))
    .sort((a, b) => b.count - a.count);
});

const foreColor = computed(() => (darkModeStore.isDark ? '#e5e7eb' : '#1f2937'));
const axisLabelColor = computed(() => (darkModeStore.isDark ? '#d4d4d4' : '#404040'));

const stackTotals = computed(() => fileTypeStats.value.slice(0, 10).map((stat) => stat.additions + stat.deletions));

const fileTypeChartOption = computed<EChartsOption>(() => ({
  color: ['#4ade80', '#f87171'],
  textStyle: { color: foreColor.value },
  toolbox: {
    feature: { dataZoom: { xAxisIndex: 'none' }, restore: {}, saveAsImage: {} },
    iconStyle: { borderColor: foreColor.value },
  },
  dataZoom: [{ type: 'inside', orient: 'vertical' }],
  tooltip: {
    trigger: 'axis',
    axisPointer: { type: 'shadow' },
    backgroundColor: darkModeStore.isDark ? 'rgba(23, 23, 23, 0.95)' : 'rgba(255, 255, 255, 0.95)',
    borderColor: 'transparent',
    textStyle: { color: darkModeStore.isDark ? '#e5e5e5' : '#1f2937' },
    formatter: (params) => axisTooltip(asAxisRows(params), (value) => Number(value).toLocaleString()),
  },
  legend: { top: 0, left: 0, textStyle: { color: axisLabelColor.value } },
  grid: { left: '3%', right: '6%', bottom: '3%', top: 40, containLabel: true },
  xAxis: {
    type: 'value',
    axisLabel: { color: axisLabelColor.value, formatter: (val: number) => Number(val).toLocaleString() },
  },
  yAxis: {
    type: 'category',
    // echarts starts a category axis at the bottom; these are ranked, so the first is the top.
    inverse: true,
    data: fileTypeStats.value.slice(0, 10).map((stat) => stat.language),
    axisLabel: { color: axisLabelColor.value },
  },
  series: [
    ...fileTypeChartSeries.value.map((series) => ({
      name: series.name,
      type: 'bar' as const,
      stack: 'lines',
      itemStyle: { borderRadius: 4, borderWidth: 1, borderColor: darkModeStore.isDark ? '#262626' : '#fff' },
      data: series.data,
      label: {
        show: showDataLabels.value,
        color: darkModeStore.isDark ? '#ffffff' : '#000000',
        formatter: ({ value }: { value: unknown }) => Number(value).toLocaleString(),
      },
    })),
    // echarts labels a segment, never a stack, and this total is shown whether or not the
    // per-segment labels are. It rides on an empty series at the end of the stack.
    {
      // Deliberately unnamed: the legend is built from series names, so this one stays out of it.
      type: 'bar' as const,
      stack: 'lines',
      silent: true,
      // The axis tooltip lists every series at that value, and this one would report itself as
      // an unnamed zero.
      tooltip: { show: false },
      // Zero, so it adds no width; it exists only to carry the label at the end of the stack.
      data: stackTotals.value.map(() => 0),
      itemStyle: { color: 'transparent' },
      label: {
        show: true,
        position: 'right',
        fontSize: 13,
        fontWeight: 900,
        color: darkModeStore.isDark ? '#ffffff' : '#000000',
        formatter: ({ dataIndex }: { dataIndex: number }) => stackTotals.value[dataIndex].toLocaleString(),
      },
    },
  ],
}));

const fileTypeChartSeries = computed(() => [
  {
    name: 'Additions',
    data: fileTypeStats.value.slice(0, 10).map((stat) => stat.additions),
  },
  {
    name: 'Deletions',
    data: fileTypeStats.value.slice(0, 10).map((stat) => stat.deletions),
  },
]);

const totalImpact = computed(() => {
  let additions = 0;
  let deletions = 0;

  for (const mr of mergeRequests.value) {
    if (mr.private) continue;
    for (const diff of mr.diffStats) {
      additions += diff.additions;
      deletions += diff.deletions;
    }
  }

  return {
    additions,
    deletions,
    total: additions + deletions,
    ratio: additions / (additions + deletions),
  };
});

const languageShare = computed(() => {
  const totalChanges = fileTypeStats.value.reduce((sum, stat) => sum + stat.additions + stat.deletions, 0);
  return fileTypeStats.value
    .map((stat) => ({
      language: stat.language,
      color: stat.color,
      percentage: (((stat.additions + stat.deletions) / totalChanges) * 100).toFixed(1),
    }))
    .sort((a, b) => Number.parseFloat(b.percentage) - Number.parseFloat(a.percentage));
});
</script>

<template>
  <div class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800">
    <div class="flex flex-col gap-4 mb-6">
      <h2 class="text-2xl font-bold text-neutral-900 dark:text-white">MR Diff Stats</h2>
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
      <!-- Impact Stats -->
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
            <CountUp :end-val="totalImpact.ratio * 100" :duration="2" :decimal-places="1" />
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

      <!-- File Type Distribution -->
      <div class="mb-8 p-4 bg-white dark:bg-neutral-900/50 rounded-lg">
        <h3 class="text-lg font-semibold mb-4 text-neutral-900 dark:text-white">Language Distribution</h3>
        <!-- Language Share Bar -->
        <div class="mb-6 relative h-6 rounded-full overflow-hidden bg-neutral-200 dark:bg-neutral-800">
          <div
            v-for="(lang, index) in languageShare"
            :key="index"
            class="absolute h-full transition-all"
            :style="{
              backgroundColor: lang.color,
              left: languageShare.slice(0, index).reduce((sum, l) => sum + parseFloat(l.percentage), 0) + '%',
              width: lang.percentage + '%',
            }"
            :title="`${lang.language}: ${lang.percentage}%`"
          ></div>
        </div>
        <div class="flex flex-wrap gap-3 mb-6">
          <div v-for="(lang, index) in languageShare.slice(0, 5)" :key="index" class="flex items-center gap-2 text-sm">
            <div class="w-2.5 h-2.5 rounded-full" :style="{ backgroundColor: lang.color }"></div>
            <span class="text-neutral-700 dark:text-neutral-300">{{ lang.language }} {{ lang.percentage }}%</span>
          </div>
          <div v-if="languageShare.length > 5" class="text-sm text-neutral-500 dark:text-neutral-400">
            + {{ languageShare.length - 5 }} more
          </div>
        </div>

        <div class="h-[350px]">
          <VChart :option="fileTypeChartOption" autoresize class="w-full h-full" />
        </div>
      </div>

      <!-- Collapsible File Type Details -->
    </template>
  </div>
</template>

<script setup lang="ts">
import type { EChartsOption } from 'echarts';
import { TreemapChart } from 'echarts/charts';
import { TitleComponent, ToolboxComponent, TooltipComponent } from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { computed, ref } from 'vue';
import VChart from 'vue-echarts';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../components/CapabilityNotice.vue';
import { foreground, toolbox, tooltipShell } from '../components/charts';
import { useDarkMode } from '../components/composables/useDarkMode';
import { useIsMobile } from '../components/composables/useIsMobile';
import { html } from '../components/tooltip';
import { formatNumber, projectLabels } from '../components/utils';
import { type DirectorySource, directoryImpact } from './directoryImpact';
import { inProject, type ProjectPathRecord, projectPaths } from './projectFilter';

use([CanvasRenderer, TreemapChart, TitleComponent, ToolboxComponent, TooltipComponent]);

const isDark = useDarkMode();
const isMobile = useIsMobile();

// A directory's impact is a sum over itemised diffs, so the page hands over public merge requests
// alone. No file type counts, unlike the two panels beside this one: a diff's path places its lines.
const props = defineProps<{
  publicAssignedMergeRequests: (DirectorySource & ProjectPathRecord)[];
  publicAuthoredMergeRequests: (DirectorySource & ProjectPathRecord)[];
  publicReviewedMergeRequests: (DirectorySource & ProjectPathRecord)[];
  capabilities: RunCapabilities;
}>();

const selectedType = ref<'authored' | 'reviewed' | 'assigned'>('authored');
const selectedProject = ref<string>('all');

const currentMergeRequests = computed(() => {
  const byType = {
    assigned: props.publicAssignedMergeRequests,
    reviewed: props.publicReviewedMergeRequests,
    authored: props.publicAuthoredMergeRequests,
  };
  return byType[selectedType.value];
});

const projects = computed(() => projectPaths(currentMergeRequests.value));

const labelFor = computed(() => projectLabels(projects.value));

const mergeRequests = computed(() => inProject(currentMergeRequests.value, selectedProject.value));

const impact = computed(() => directoryImpact(mergeRequests.value));

const treemapPalette = [
  '#3B82F6',
  '#10B981',
  '#6366F1',
  '#F59E0B',
  '#EC4899',
  '#8B5CF6',
  '#14B8A6',
  '#F97316',
  '#06B6D4',
  '#84CC16',
];

const foreColor = computed(() => foreground('chrome', isDark.value));

const directoryChartOption = computed<EChartsOption>(() => ({
  toolbox: toolbox({ colour: foreColor.value }),
  textStyle: { color: foreColor.value },
  title: {
    text: `You've merged code on ${formatNumber(impact.value.directories.length)} directories`,
    left: 'center',
    textStyle: { fontSize: isMobile.value ? 14 : 18, color: isDark.value ? '#9ca3af' : '#000000' },
  },
  tooltip: {
    ...tooltipShell(isDark.value),
    formatter: (params) => {
      const { name, value } = Array.isArray(params) ? params[0] : params;
      return html`${name ?? ''}: ${Number(value).toLocaleString()}`;
    },
  },
  series: [
    {
      type: 'treemap',
      roam: false,
      nodeClick: false,
      breadcrumb: { show: false },
      // Anchored on all four sides; echarts otherwise centres the treemap at 80% of the box.
      top: 40,
      left: 0,
      right: 0,
      bottom: 0,
      label: {
        show: true,
        fontSize: isMobile.value ? 10 : 12,
        formatter: ({ name, value }: { name: string; value: unknown }) => `${name}\n${Number(value).toLocaleString()}`,
      },
      data: impact.value.directories.map((stat, index) => ({
        name: stat.directory,
        value: stat.impact,
        itemStyle: { color: treemapPalette[index % treemapPalette.length] },
      })),
    },
  ],
}));
</script>

<template>
  <!-- Directory Impact -->
  <div class="p-4 sm:p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800">
    <h3 class="text-base sm:text-lg font-semibold mb-4 text-neutral-900 dark:text-white">Directory Impact</h3>
    <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" />
    <template v-else>
      <div class="mb-4 flex flex-col sm:flex-row gap-2 sm:gap-4 sm:items-center">
        <select
          v-model="selectedType"
          class="w-full sm:w-auto sm:max-w-xs bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-md px-3 py-2 text-sm"
        >
          <option value="authored">Authored MRs</option>
          <option value="reviewed">Reviewed MRs</option>
          <option value="assigned">Assigned MRs</option>
        </select>
        <select
          v-model="selectedProject"
          class="w-full sm:w-auto sm:max-w-sm bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-md px-3 py-2 text-sm"
        >
          <option value="all">All Projects</option>
          <option v-for="project in projects" :key="project" :value="project">
            {{ labelFor.get(project) }}
          </option>
        </select>
      </div>
      <div :class="isMobile ? 'h-[250px]' : 'h-[350px]'">
        <VChart :option="directoryChartOption" autoresize class="w-full h-full" />
      </div>
      <div
        v-if="impact.root.count > 0"
        class="mt-3 text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 text-center"
      >
        Note: {{ impact.root.count }} files in root directory with {{ formatNumber(impact.root.impact) }} total changes
        were excluded
      </div>
    </template>
  </div>
</template>

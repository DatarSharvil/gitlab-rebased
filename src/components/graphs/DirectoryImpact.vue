<script setup lang="ts">
import type { EChartsOption } from 'echarts';
import { TreemapChart } from 'echarts/charts';
import { TitleComponent, ToolboxComponent, TooltipComponent } from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { createPinia } from 'pinia';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import VChart from 'vue-echarts';
import type { z } from 'zod';
import type { mergeRequestsSchema } from '../../node/merge_request/merge_request_etl';
import type { RunCapabilities } from '../../shared/capabilities';
import CapabilityNotice from '../CapabilityNotice.vue';
import { useDarkModeStore } from '../stores/darkMode';
import { html } from '../tooltip';
import { formatNumber, projectLabels } from '../utils';

use([CanvasRenderer, TreemapChart, TitleComponent, ToolboxComponent, TooltipComponent]);

const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
const isMobile = ref(window.innerWidth < 640);

onMounted(() => {
  darkModeStore.init();

  const handleResize = () => {
    isMobile.value = window.innerWidth < 640;
  };

  window.addEventListener('resize', handleResize);
  handleResize();

  onUnmounted(() => {
    window.removeEventListener('resize', handleResize);
  });
});

const props = defineProps<{
  assignedMRs: z.infer<typeof mergeRequestsSchema>;
  authoredMRs: z.infer<typeof mergeRequestsSchema>;
  reviewedMRs: z.infer<typeof mergeRequestsSchema>;
  capabilities: RunCapabilities;
}>();

const selectedType = ref<'authored' | 'reviewed' | 'assigned'>('authored');
const includePrivate = ref(false);
const selectedProject = ref<string>('all');

const currentStats = computed(() => {
  const statsMap = {
    assigned: props.assignedMRs,
    reviewed: props.reviewedMRs,
    authored: props.authoredMRs,
  };
  return statsMap[selectedType.value];
});

const projects = computed(() => {
  const stats = currentStats.value;
  const projectSet = new Set<string>();

  for (const mr of stats.publicMergeRequests) {
    if (mr.projectFullPath) {
      projectSet.add(mr.projectFullPath);
    }
  }

  return Array.from(projectSet).sort();
});

const labelFor = computed(() => projectLabels(projects.value));

const mergeRequests = computed(() => {
  const stats = currentStats.value;
  const publicMRs =
    selectedProject.value === 'all'
      ? stats.publicMergeRequests
      : stats.publicMergeRequests.filter((mr) => mr.projectFullPath === selectedProject.value);

  const privateMRs = selectedProject.value === 'all' && includePrivate.value ? stats.privateMergeRequests : [];

  return [...publicMRs, ...privateMRs];
});

const directoryStats = computed(() => {
  const stats = new Map<string, { count: number; additions: number; deletions: number }>();

  for (const mr of mergeRequests.value) {
    if (mr.private) continue;
    for (const diff of mr.diffStats) {
      const path = diff.path;
      const directory = path.split('/').slice(0, -1).join('/') || '/';

      const current = stats.get(directory) ?? {
        count: 0,
        additions: 0,
        deletions: 0,
      };
      stats.set(directory, current);
      current.count++;
      current.additions += diff.additions;
      current.deletions += diff.deletions;
    }
  }

  return Array.from(stats.entries())
    .filter(([directory]) => directory !== '/')
    .map(([directory, data]) => ({
      directory,
      ...data,
      impact: data.additions + data.deletions,
    }))
    .sort((a, b) => b.impact - a.impact);
});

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

const directoryChartOption = computed<EChartsOption>(() => ({
  toolbox: { feature: { saveAsImage: {} }, iconStyle: { borderColor: darkModeStore.isDark ? '#e5e7eb' : '#1f2937' } },
  textStyle: { color: darkModeStore.isDark ? '#e5e7eb' : '#1f2937' },
  title: {
    text: `You've merged code on ${formatNumber(directoryStats.value.length)} directories`,
    left: 'center',
    textStyle: { fontSize: isMobile.value ? 14 : 18, color: darkModeStore.isDark ? '#9ca3af' : '#000000' },
  },
  tooltip: {
    backgroundColor: darkModeStore.isDark ? 'rgba(23, 23, 23, 0.95)' : 'rgba(255, 255, 255, 0.95)',
    borderColor: 'transparent',
    textStyle: { color: darkModeStore.isDark ? '#e5e5e5' : '#1f2937' },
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
      data: directoryStats.value.map((stat, index) => ({
        name: stat.directory,
        value: stat.impact,
        itemStyle: { color: treemapPalette[index % treemapPalette.length] },
      })),
    },
  ],
}));

// Root directory stats
const rootDirectoryStats = computed(() => {
  const stats = {
    count: 0,
    additions: 0,
    deletions: 0,
    impact: 0,
  };

  for (const mr of mergeRequests.value) {
    if (mr.private) continue;
    for (const diff of mr.diffStats) {
      const directory = diff.path.split('/').slice(0, -1).join('/') || '/';
      if (directory === '/') {
        stats.count++;
        stats.additions += diff.additions;
        stats.deletions += diff.deletions;
        stats.impact = stats.additions + stats.deletions;
      }
    }
  }

  return stats;
});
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
        v-if="rootDirectoryStats.count > 0"
        class="mt-3 text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 text-center"
      >
        Note: {{ rootDirectoryStats.count }} files in root directory with
        {{ formatNumber(rootDirectoryStats.impact) }} total changes were excluded
      </div>
    </template>
  </div>
</template>

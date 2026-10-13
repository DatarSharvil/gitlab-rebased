<script setup lang="ts">
import type { EChartsOption } from 'echarts';
import { TreemapChart } from 'echarts/charts';
import { TitleComponent, ToolboxComponent, TooltipComponent } from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { computed } from 'vue';
import VChart from 'vue-echarts';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../components/CapabilityNotice.vue';
import { foreground, toolbox, tooltipShell } from '../components/charts';
import { useDarkMode } from '../components/composables/useDarkMode';
import { useIsMobile } from '../components/composables/useIsMobile';
import { html } from '../components/tooltip';
import { formatNumber } from '../components/utils';
import { type DirectorySource, directoryImpact } from './directoryImpact';
import type { ProjectPathRecord } from './projectFilter';
import RoleProjectFilter from './RoleProjectFilter.vue';
import { useRoleAndProject } from './useRoleAndProject';

const props = defineProps<{
  publicAssignedMergeRequests: (DirectorySource & ProjectPathRecord)[];
  publicAuthoredMergeRequests: (DirectorySource & ProjectPathRecord)[];
  publicReviewedMergeRequests: (DirectorySource & ProjectPathRecord)[];
  capabilities: RunCapabilities;
}>();

use([CanvasRenderer, TreemapChart, TitleComponent, ToolboxComponent, TooltipComponent]);

const isDark = useDarkMode();
const isMobile = useIsMobile();

const { role, project, projectOptions, mergeRequests } = useRoleAndProject(() => ({
  assigned: props.publicAssignedMergeRequests,
  reviewed: props.publicReviewedMergeRequests,
  authored: props.publicAuthoredMergeRequests,
}));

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
  <div class="gl-p-5 sm:gl-p-6 gl-bg-default gl-rounded-xl gl-border-1 gl-border-default">
    <h3 class="gl-text-lg gl-leading-24 sm:gl-text-500-fixed sm:gl-leading-28 gl-font-bold gl-mb-5 gl-text-strong">
      Directory Impact
    </h3>
    <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" />
    <template v-else>
      <div class="gl-mb-5 gl-flex gl-flex-wrap gl-gap-5 gl-items-center">
        <RoleProjectFilter v-model:role="role" v-model:project="project" :project-options="projectOptions" />
      </div>
      <div :class="isMobile ? 'gl-h-31' : 'gl-h-48'">
        <VChart :option="directoryChartOption" autoresize class="gl-w-full gl-h-full" />
      </div>
      <div
        v-if="impact.root.count > 0"
        class="gl-mt-4 gl-text-sm gl-leading-16 sm:gl-text-base sm:gl-leading-20 gl-text-subtle gl-text-center"
      >
        Note: {{ impact.root.count }} files in root directory with {{ formatNumber(impact.root.impact) }} total changes
        were excluded
      </div>
    </template>
  </div>
</template>

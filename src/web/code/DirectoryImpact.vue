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
import { toolbox, tooltipShell } from '../components/charts';
import { useChartColors, useChartTheme } from '../components/composables/useChartColors';
import { useIsMobile } from '../components/composables/useIsMobile';
import { type ProjectPathRecord, useRecordFilter } from '../components/composables/useRecordFilter';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import { html } from '../components/tooltip';
import { formatNumber } from '../components/utils';
import { type DirectorySource, directoryImpact } from './directoryImpact';
import RoleProjectFilter from './RoleProjectFilter.vue';

const props = defineProps<{
  publicAssignedMergeRequests: (DirectorySource & ProjectPathRecord)[];
  publicAuthoredMergeRequests: (DirectorySource & ProjectPathRecord)[];
  publicReviewedMergeRequests: (DirectorySource & ProjectPathRecord)[];
  capabilities: RunCapabilities;
}>();

use([CanvasRenderer, TreemapChart, TitleComponent, ToolboxComponent, TooltipComponent]);

const colors = useChartColors();
const theme = useChartTheme();
const isMobile = useIsMobile();

const {
  role,
  roleOptions,
  project,
  projectOptions,
  records: mergeRequests,
} = useRecordFilter({
  byRole: () => ({
    authored: props.publicAuthoredMergeRequests,
    reviewed: props.publicReviewedMergeRequests,
    assigned: props.publicAssignedMergeRequests,
  }),
});

const impact = computed(() => directoryImpact(mergeRequests.value));

const directoryChartOption = computed<EChartsOption>(() => ({
  toolbox: toolbox({ color: colors.value.icon }),
  textStyle: { color: colors.value.text },
  title: {
    text: `You've merged code on ${formatNumber(impact.value.directories.length)} directories`,
    left: 'center',
    textStyle: { fontSize: isMobile.value ? 14 : 18, color: colors.value.text },
  },
  tooltip: {
    ...tooltipShell(colors.value),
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
      data: impact.value.directories.map((stat, index) => {
        const { fill, label } = colors.value.categorical[index % colors.value.categorical.length];
        return { name: stat.directory, value: stat.impact, itemStyle: { color: fill }, label: { color: label } };
      }),
    },
  ],
}));
</script>

<template>
  <RebasedCard title="Directory impact">
    <template v-if="capabilities.diffStats" #filters>
      <RoleProjectFilter
        v-model:role="role"
        v-model:project="project"
        :role-options="roleOptions"
        :project-options="projectOptions"
      />
    </template>
    <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" />
    <template v-else>
      <div class="gl-h-31 sm:gl-h-48">
        <VChart :theme="theme" :option="directoryChartOption" autoresize class="gl-w-full gl-h-full" />
      </div>
      <div
        v-if="impact.root.count > 0"
        class="gl-mt-4 gl-text-sm gl-leading-16 sm:gl-text-base sm:gl-leading-20 gl-text-subtle gl-text-center"
      >
        Note: {{ impact.root.count }} files in root directory with {{ formatNumber(impact.root.impact) }} total changes
        were excluded
      </div>
    </template>
  </RebasedCard>
</template>

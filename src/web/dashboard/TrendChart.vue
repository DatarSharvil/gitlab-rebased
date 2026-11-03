<script setup lang="ts">
import { LineChart } from 'echarts/charts';
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  ToolboxComponent,
  TooltipComponent,
} from 'echarts/components';
import { computed } from 'vue';
import VChart from 'vue-echarts';
import { lineTrend } from '../components/charts';
import { useChart } from '../components/composables/useChart';
import type { MergeRequestRole as Role } from './people/mrCollaborators';
import type { TrendView } from './trendSeries';

const props = defineProps<{
  trend: { categories: string[]; data: Partial<Record<Role, number[]>> };
  view: TrendView;
  valueAxis: string;
  unit?: string;
}>();

const { colors, theme } = useChart([
  LineChart,
  TooltipComponent,
  GridComponent,
  LegendComponent,
  DataZoomComponent,
  ToolboxComponent,
]);

const ROLE_NAMES = { authored: 'Authored', reviewed: 'Reviewed', assigned: 'Assigned' } as const;

const option = computed(() =>
  lineTrend({
    categories: props.trend.categories,
    axis: props.view === 'monthly' ? 'Month' : 'Milestone',
    valueAxis: props.valueAxis,
    unit: props.unit,
    rotate: props.view === 'milestone',
    series: (Object.entries(props.trend.data) as [Role, number[]][]).map(([role, data]) => ({
      name: ROLE_NAMES[role],
      color: colors.value.series[role],
      data,
    })),
  }),
);
</script>

<template>
  <div class="gl-h-48">
    <VChart :key="view" :theme="theme" :option="option" autoresize class="gl-w-full gl-h-full" />
  </div>
</template>

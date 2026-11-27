<script setup lang="ts">
import type { EChartsOption } from 'echarts';
import { BarChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { computed } from 'vue';
import VChart from 'vue-echarts';
import { asAxisRows, axisTooltip, trendAxes } from '../../components/charts';
import { useChart } from '../../components/composables/useChart';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import type { TrendView } from '../trendSeries';

const props = defineProps<{
  figure: { categories: string[]; data: { closed: number[]; open: number[] } };
  view: TrendView;
  noun: 'issues' | 'epics';
}>();

const { chart, theme } = useChart([BarChart, TooltipComponent, GridComponent, LegendComponent]);

const SERIES = [
  { key: 'closed', name: 'Closed' },
  { key: 'open', name: 'Still open' },
] as const;

const rotate = computed(() => props.view === 'milestone');

const option = computed((): EChartsOption => {
  const colors = chart.value.categorical(SERIES.length);
  const frame = trendAxes({
    categories: props.figure.categories,
    axis: rotate.value ? 'Milestone' : 'Month',
    valueAxis: `Number of ${props.noun}`,
    rotate: rotate.value,
  });
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => axisTooltip(asAxisRows(params), (value) => String(value)),
    },
    ...frame,
    yAxis: { ...frame.yAxis, minInterval: 1 },
    series: SERIES.map(({ key, name }, index) => ({
      name,
      type: 'bar',
      stack: 'opened',
      barMaxWidth: 40,
      itemStyle: chart.value.seriesFill(colors[index], { index }),
      data: props.figure.data[key],
    })),
  };
});
</script>

<template>
  <RebasedCard
    :title="`${noun === 'issues' ? 'Issues' : 'Epics'} opened and closed`"
    :heading-level="4"
    :description="`Opened each ${view === 'monthly' ? 'month' : 'milestone'}, and how many of those are closed now`"
  >
    <div class="gl-h-48">
      <VChart :key="view" :theme="theme" :option="option" autoresize class="gl-w-full gl-h-full" />
    </div>
  </RebasedCard>
</template>

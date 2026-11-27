<script setup lang="ts">
import type { EChartsOption } from 'echarts';
import { BarChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { computed } from 'vue';
import VChart from 'vue-echarts';
import { asAxisRows, axisTooltip } from '../../components/charts';
import { useChart } from '../../components/composables/useChart';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import { RANKED_INTERACTIONS, type Reciprocity } from './interactions';

const { people } = defineProps<{ people: Reciprocity[] }>();

const { chart, theme } = useChart([BarChart, TooltipComponent, GridComponent, LegendComponent]);

const ranked = computed(() => people.slice(0, RANKED_INTERACTIONS));

const most = computed(() => Math.max(1, ...ranked.value.flatMap(({ given, received }) => [given, received])));

const count = (value: unknown) => Math.abs(Number(value)).toLocaleString();

const side = (name: string, role: 'reviewed' | 'authored', values: number[]) => {
  const color = chart.value.role(role);
  return {
    name,
    type: 'bar' as const,
    stack: 'reciprocity',
    barMaxWidth: 20,
    color,
    data: values.map((value) => ({
      value,
      itemStyle: {
        ...chart.value.valueFill(Math.abs(value) / most.value, [color], { markPx: 20 }),
        borderColor: color,
        borderWidth: 1,
        borderRadius: 2,
      },
    })),
  };
};

const option = computed<EChartsOption>(() => ({
  tooltip: {
    trigger: 'axis',
    axisPointer: { type: 'shadow' },
    formatter: (params) => axisTooltip(asAxisRows(params), count),
  },
  legend: { bottom: 0 },
  grid: { left: '3%', right: '4%', top: 8, bottom: 32, containLabel: true },
  xAxis: { type: 'value', axisLabel: { formatter: count } },
  yAxis: {
    type: 'category',
    inverse: true,
    data: ranked.value.map(({ username }) => username),
    axisTick: { show: false },
  },
  series: [
    side(
      'You reviewed',
      'reviewed',
      ranked.value.map(({ given }) => -given),
    ),
    side(
      'Reviewed yours',
      'authored',
      ranked.value.map(({ received }) => received),
    ),
  ],
}));
</script>

<template>
  <RebasedCard v-if="ranked.length" variant="unboxed" title="Review reciprocity">
    <div class="gl-h-48">
      <VChart :theme="theme" :option="option" autoresize class="gl-w-full gl-h-full" />
    </div>
  </RebasedCard>
</template>

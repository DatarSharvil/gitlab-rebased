<script setup lang="ts">
import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { computed } from 'vue';
import VChart from 'vue-echarts';
import { asAxisRows } from '../../components/charts';
import { useChart } from '../../components/composables/useChart';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import { html } from '../../components/tooltip';
import { pluralize } from '../../components/utils';
import { formatDuration } from './mergeRequestStats';
import { mergeTimeBins } from './speedTiers';

const props = defineProps<{ hours: number[] }>();

const { chart, theme } = useChart([BarChart, TooltipComponent, GridComponent]);

const bins = computed(() => mergeTimeBins(props.hours));

const span = (index: number) => {
  const below = bins.value[index].below;
  const from = bins.value[index - 1]?.below;
  if (from === undefined) return `under ${formatDuration(below)}`;
  return Number.isFinite(below)
    ? `${formatDuration(from)} to ${formatDuration(below)}`
    : `${formatDuration(from)} or more`;
};

const option = computed(() => ({
  tooltip: {
    trigger: 'axis',
    axisPointer: { type: 'shadow' },
    formatter: (params: unknown) => {
      const [row] = asAxisRows(params) as { dataIndex: number; value: number; axisValueLabel: string }[];
      return html`${row.axisValueLabel}, ${span(row.dataIndex)}: ${pluralize(row.value, 'merge request')}`;
    },
  },
  grid: { left: '3%', right: '4%', bottom: '3%', top: '10%', containLabel: true },
  xAxis: {
    type: 'category',
    data: bins.value.map(({ label }) => label),
    axisLabel: { fontSize: 11 },
    axisTick: { show: false },
  },
  yAxis: { type: 'value', minInterval: 1 },
  series: [
    {
      type: 'bar',
      barWidth: '60%',
      data: bins.value.map((bin) => ({
        value: bin.count,
        itemStyle: { ...chart.value.seriesFill(bin.paint(chart.value)), borderRadius: [2, 2, 0, 0] },
      })),
      animationDuration: 1500,
      animationEasing: 'cubicOut',
    },
  ],
}));
</script>

<template>
  <RebasedCard
    v-if="bins.length > 0"
    variant="unboxed"
    title="Merge-time distribution"
    description="How many merge requests merged within each speed tier"
    class="gl-h-full gl-flex gl-flex-col"
  >
    <div class="gl-flex-1 gl-min-h-31">
      <VChart :theme="theme" :option="option" autoresize class="gl-w-full gl-h-full" />
    </div>
  </RebasedCard>
</template>

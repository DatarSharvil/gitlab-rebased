<script setup lang="ts">
import { ScatterChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { format } from 'echarts/core';
import { computed } from 'vue';
import VChart from 'vue-echarts';
import { useChart } from '../../components/composables/useChart';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import { html } from '../../components/tooltip';
import { pluralize } from '../../components/utils';
import { formatDuration, type SizePoint } from './mergeRequestStats';

const props = defineProps<{ points: SizePoint[]; diffStats: boolean }>();

const { chart, theme } = useChart([ScatterChart, TooltipComponent, GridComponent]);

type Bubble = [size: number, hours: number, commits: number, caption: string];

const most = computed(() => Math.max(1, ...props.points.map(({ commits }) => commits)));

const option = computed(() => {
  const color = chart.value.role('authored');
  return {
    tooltip: {
      trigger: 'item',
      formatter: ({ value: [size, hours, commits, caption] }: { value: Bubble }) =>
        html`${caption}<br />${[
          ...(props.diffStats ? [`${pluralize(size, 'line')} changed`] : []),
          pluralize(commits, 'commit'),
          `merged in ${formatDuration(hours)}`,
        ].join(', ')}`,
    },
    grid: { left: 58, right: '4%', bottom: 40, top: '8%', containLabel: true },
    xAxis: {
      type: 'value',
      name: props.diffStats ? 'Lines changed' : 'Commits',
      nameLocation: 'middle',
      nameGap: 30,
      axisLabel: { formatter: (value: number) => format.addCommas(value) },
    },
    yAxis: { type: 'value', name: 'Hours to merge', nameLocation: 'middle', nameGap: 48 },
    series: [
      {
        type: 'scatter',
        data: props.points.map(({ size, hours, commits, caption }): Bubble => [size, hours, commits, caption]),
        symbolSize: ([, , commits]: Bubble) => 8 + 20 * Math.sqrt(commits / most.value),
        itemStyle: { color, opacity: 0.55, borderColor: color, borderWidth: 1.5 },
      },
    ],
  };
});
</script>

<template>
  <RebasedCard
    v-if="points.length"
    title="Size against time to merge"
    :heading-level="4"
    description="Each bubble is a merge request, sized by its commits"
    class="gl-mt-5"
  >
    <div class="gl-h-48">
      <VChart :theme="theme" :option="option" autoresize class="gl-w-full gl-h-full" />
    </div>
  </RebasedCard>
</template>

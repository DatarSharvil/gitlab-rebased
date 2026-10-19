<script setup lang="ts">
import { BarChart, GaugeChart } from 'echarts/charts';
import { GridComponent, TitleComponent, TooltipComponent } from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { computed } from 'vue';
import VChart from 'vue-echarts';
import { tooltipShell } from '../components/charts';
import { useChartColors, useChartTheme } from '../components/composables/useChartColors';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import { html } from '../components/tooltip';
import {
  type MergeRequestDurationSource,
  mean,
  median,
  recomputedDurationsInHours,
} from '../figures/mergeRequestDurations';
import { useFadeIn } from './useFadeIn';

const props = defineProps<{
  authoredMergeRequests: MergeRequestDurationSource;
  reviewsGiven: number;
}>();

use([CanvasRenderer, GaugeChart, BarChart, TitleComponent, TooltipComponent, GridComponent]);

type AxisTooltipParams = { name: string; value: number }[];
type BarLabelParams = { value: number };

useFadeIn('container', 0.6);
const colors = useChartColors();
const theme = useChartTheme();

const mergeTimeStats = computed(() => {
  const mergeTimes = recomputedDurationsInHours(props.authoredMergeRequests);

  if (mergeTimes.length === 0) {
    return { avg: 0, median: 0, fastest: 0, slowest: 0, count: 0 };
  }

  return {
    avg: mean(mergeTimes),
    median: median(mergeTimes),
    fastest: mergeTimes[0],
    slowest: mergeTimes[mergeTimes.length - 1],
    count: mergeTimes.length,
  };
});

const formatDuration = (hours: number) => {
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  if (hours < 24) return `${Math.round(hours)}h`;
  const days = Math.floor(hours / 24);
  const remainingHours = Math.round(hours % 24);
  if (remainingHours === 0) return `${days}d`;
  return `${days}d ${remainingHours}h`;
};

const speedRating = computed(() => {
  const hours = mergeTimeStats.value.median;
  if (hours === 0) return { label: 'N/A', color: '#9ca3af', score: 0 };
  if (hours < 4) return { label: 'Lightning', color: '#1aaa55', score: 95 };
  if (hours < 12) return { label: 'Fast', color: '#1f75cb', score: 80 };
  if (hours < 24) return { label: 'Quick', color: '#6b4fbb', score: 65 };
  if (hours < 48) return { label: 'Steady', color: '#fca326', score: 50 };
  if (hours < 96) return { label: 'Moderate', color: '#fc6d26', score: 35 };
  return { label: 'Thorough', color: '#e24329', score: 20 };
});

const gaugeOption = computed(() => ({
  series: [
    {
      type: 'gauge',
      startAngle: 180,
      endAngle: 0,
      min: 0,
      max: 100,
      center: ['50%', '70%'],
      radius: '100%',
      splitNumber: 5,
      pointer: {
        icon: 'triangle',
        length: '60%',
        width: 10,
        offsetCenter: [0, '-10%'],
        itemStyle: {
          color: speedRating.value.color,
        },
      },
      axisLine: {
        lineStyle: {
          width: 20,
          color: [
            [0.2, '#e24329'],
            [0.4, '#fc6d26'],
            [0.6, '#fca326'],
            [0.8, '#1f75cb'],
            [1, '#1aaa55'],
          ],
        },
      },
      axisTick: {
        show: false,
      },
      splitLine: {
        show: false,
      },
      axisLabel: {
        show: false,
      },
      detail: {
        fontSize: 20,
        fontWeight: 'bold',
        offsetCenter: [0, '20%'],
        formatter: () => speedRating.value.label,
        color: speedRating.value.color,
      },
      data: [{ value: speedRating.value.score }],
      animationDuration: 2000,
      animationEasing: 'elasticOut',
    },
  ],
}));

const breakdownOption = computed(() => ({
  tooltip: {
    trigger: 'axis',
    ...tooltipShell(colors.value),
    formatter: (params: AxisTooltipParams) => {
      return html`${params[0].name}: ${formatDuration(params[0].value)}`;
    },
  },
  grid: {
    left: '5%',
    right: '5%',
    top: '10%',
    bottom: '10%',
    containLabel: true,
  },
  xAxis: {
    type: 'value',
    show: false,
    max: Math.max(mergeTimeStats.value.slowest, 1),
  },
  yAxis: {
    type: 'category',
    data: ['Fastest', 'Median', 'Average', 'Slowest'],
    axisLabel: { color: colors.value.axisText, fontSize: 11 },
    axisLine: { show: false },
    axisTick: { show: false },
  },
  series: [
    {
      type: 'bar',
      data: [
        {
          value: mergeTimeStats.value.fastest,
          itemStyle: { color: '#1aaa55', borderRadius: [0, 4, 4, 0] },
        },
        {
          value: mergeTimeStats.value.median,
          itemStyle: { color: '#1f75cb', borderRadius: [0, 4, 4, 0] },
        },
        {
          value: mergeTimeStats.value.avg,
          itemStyle: { color: '#6b4fbb', borderRadius: [0, 4, 4, 0] },
        },
        {
          value: mergeTimeStats.value.slowest,
          itemStyle: { color: '#fc6d26', borderRadius: [0, 4, 4, 0] },
        },
      ],
      barWidth: '50%',
      label: {
        show: true,
        position: 'right',
        formatter: (params: BarLabelParams) => formatDuration(params.value),
        color: colors.value.text,
        fontSize: 11,
      },
      animationDuration: 1500,
      animationEasing: 'cubicOut',
    },
  ],
}));
</script>

<template>
  <div ref="container" class="gl-h-full">
    <RebasedCard title="Merge Speed" description="How fast your MRs get merged" class="gl-h-full">
      <div class="gl-grid gl-grid-cols-1 lg:gl-grid-cols-2 gl-gap-5">
        <div class="gl-flex gl-flex-col gl-items-center">
          <div class="gl-w-full gl-h-20">
            <VChart :theme="theme" :option="gaugeOption" autoresize class="gl-w-full gl-h-full" />
          </div>
          <div class="gl-text-center gl-mt-3">
            <div class="gl-text-700-fixed gl-leading-32 gl-font-bold gl-text-strong">
              {{ formatDuration(mergeTimeStats.median) }}
            </div>
            <div class="gl-text-base gl-leading-20 gl-text-subtle">median time to merge</div>
          </div>
        </div>

        <div class="gl-flex gl-flex-col">
          <div class="gl-flex-1 gl-min-h-20">
            <VChart :theme="theme" :option="breakdownOption" autoresize class="gl-w-full gl-h-full" />
          </div>
        </div>
      </div>

      <div class="gl-mt-5 gl-grid gl-grid-cols-2 gl-gap-5">
        <div class="gl-text-center gl-p-4 gl-rounded-lg gl-bg-feedback-success">
          <div class="gl-text-500-fixed gl-leading-28 gl-font-bold gl-text-feedback-success">
            {{ mergeTimeStats.count }}
          </div>
          <div class="gl-text-sm gl-leading-16 gl-text-subtle">MRs merged</div>
        </div>
        <div class="gl-text-center gl-p-4 gl-rounded-lg gl-bg-feedback-warning">
          <div class="gl-text-500-fixed gl-leading-28 gl-font-bold gl-text-feedback-warning">
            {{ props.reviewsGiven }}
          </div>
          <div class="gl-text-sm gl-leading-16 gl-text-subtle">reviews given</div>
        </div>
      </div>
    </RebasedCard>
  </div>
</template>

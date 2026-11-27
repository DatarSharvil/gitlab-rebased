<script setup lang="ts">
import { BarChart, GaugeChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { computed } from 'vue';
import VChart from 'vue-echarts';
import { useChart } from '../../components/composables/useChart';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import { html } from '../../components/tooltip';
import {
  type MergeRequestDurationSource,
  mean,
  median,
  recomputedDurationsInHours,
} from '../../figures/mergeRequestDurations';
import MergeTimeHistogram from './MergeTimeHistogram.vue';
import { formatDuration } from './mergeRequestStats';
import { breakdownColors, gaugeBands, speedTier } from './speedTiers';

const props = defineProps<{
  authoredMergeRequests: MergeRequestDurationSource;
  reviewsGiven: number;
}>();

const { chart, theme } = useChart([GaugeChart, BarChart, TooltipComponent, GridComponent]);

type AxisTooltipParams = { name: string; value: number }[];
type BarLabelParams = { value: number };

const mergeTimes = computed(() => recomputedDurationsInHours(props.authoredMergeRequests));

const mergeTimeStats = computed(() => ({
  avg: mean(mergeTimes.value),
  median: median(mergeTimes.value),
  fastest: mergeTimes.value[0] ?? 0,
  slowest: mergeTimes.value.at(-1) ?? 0,
  count: mergeTimes.value.length,
}));

const speedRating = computed(() => {
  const tier = speedTier(mergeTimeStats.value.median);
  return { ...tier, color: tier.paint(chart.value) };
});

const breakdown = computed(() => breakdownColors(chart.value));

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
          color: gaugeBands(chart.value).map(([stop, color]) => [
            stop,
            chart.value.seriesFill(color, { markPx: 20 }).color,
          ]),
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
    formatter: (params: AxisTooltipParams) => {
      return html`${params[0].name}: ${formatDuration(params[0].value)}`;
    },
  },
  grid: {
    left: '5%',
    right: 56,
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
    axisLabel: { fontSize: 11 },
    axisLine: { show: false },
    axisTick: { show: false },
  },
  series: [
    {
      type: 'bar',
      data: [
        { value: mergeTimeStats.value.fastest, color: breakdown.value.fastest },
        { value: mergeTimeStats.value.median, color: breakdown.value.median },
        { value: mergeTimeStats.value.avg, color: breakdown.value.average },
        { value: mergeTimeStats.value.slowest, color: breakdown.value.slowest },
      ].map(({ value, color }, index) => ({
        value,
        itemStyle: { ...chart.value.seriesFill(color, { index }), borderRadius: [0, 3, 3, 0] },
      })),
      barWidth: '50%',
      label: {
        show: true,
        position: 'right',
        formatter: (params: BarLabelParams) => formatDuration(params.value),
        color: chart.value.tokens.text,
        fontSize: 11,
      },
      animationDuration: 1500,
      animationEasing: 'cubicOut',
    },
  ],
}));
</script>

<template>
  <div class="gl-grid gl-grid-cols-1 gl-gap-x-7 gl-gap-y-9" :class="{ 'xl:gl-grid-cols-2': mergeTimes.length > 0 }">
    <RebasedCard
      variant="unboxed"
      title="Merge speed"
      description="How fast your merge requests get merged"
      class="gl-h-full"
    >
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
        <RebasedCard variant="success" padding="compact" class="gl-text-center">
          <div class="gl-text-500-fixed gl-leading-28 gl-font-bold gl-text-feedback-success">
            {{ mergeTimeStats.count }}
          </div>
          <div class="gl-text-sm gl-leading-16 gl-text-subtle">Merge requests merged</div>
        </RebasedCard>
        <RebasedCard variant="warning" padding="compact" class="gl-text-center">
          <div class="gl-text-500-fixed gl-leading-28 gl-font-bold gl-text-feedback-warning">
            {{ props.reviewsGiven }}
          </div>
          <div class="gl-text-sm gl-leading-16 gl-text-subtle">reviews given</div>
        </RebasedCard>
      </div>
    </RebasedCard>

    <MergeTimeHistogram :hours="mergeTimes" />
  </div>
</template>

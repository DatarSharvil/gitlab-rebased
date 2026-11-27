<script setup lang="ts">
import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { computed } from 'vue';
import VChart from 'vue-echarts';
import { useChart } from '../../components/composables/useChart';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import { html } from '../../components/tooltip';
import { type ActivitySources, type DayPart, readerTimeZone, timeOfDayFigures } from '../../figures/activity';
import { formatHour, hourBars } from './hourBars';

const props = defineProps<ActivitySources & { gitlabYear: string }>();

const { chart, theme } = useChart([BarChart, TooltipComponent, GridComponent]);

type AxisTooltipParams = { dataIndex: number; value: number }[];

const figures = computed(() => timeOfDayFigures(props, props.gitlabYear, readerTimeZone()));

const PART_STYLE: Record<DayPart, { name: string; icon: string }> = {
  night: { name: 'Night', icon: '🌙' },
  morning: { name: 'Morning', icon: '🌅' },
  afternoon: { name: 'Afternoon', icon: '☀️' },
  evening: { name: 'Evening', icon: '🌆' },
};

const parts = computed(() =>
  figures.value.parts.map((part) => ({ ...PART_STYLE[part.part], contributions: part.contributions })),
);

const busiest = computed(() => {
  const { busiestHour, busiestPart } = figures.value;
  return busiestHour && busiestPart && { hour: busiestHour, part: PART_STYLE[busiestPart] };
});

const chartOption = computed(() => ({
  tooltip: {
    trigger: 'axis',
    formatter: (params: AxisTooltipParams) => {
      const hour = params[0].dataIndex;
      return html`${formatHour(hour)}: ${params[0].value} contributions`;
    },
  },
  grid: {
    left: '3%',
    right: '4%',
    bottom: '3%',
    top: '10%',
    containLabel: true,
  },
  xAxis: {
    type: 'category',
    data: Array.from({ length: 24 }, (_, i) => formatHour(i)),
    axisLabel: {
      fontSize: 10,
      interval: 3,
    },
    axisLine: { show: false },
    axisTick: { show: false },
  },
  yAxis: {
    type: 'value',
    axisLabel: { show: false },
    axisLine: { show: false },
    axisTick: { show: false },
  },
  series: [
    {
      data: hourBars(figures.value.hourly, figures.value.busiestHour, chart.value),
      type: 'bar',
      barWidth: '60%',
      itemStyle: {
        borderRadius: [2, 2, 0, 0],
      },
      animationDuration: 1500,
      animationEasing: 'elasticOut',
    },
  ],
}));
</script>

<template>
  <RebasedCard
    variant="unboxed"
    title="Peak hours"
    description="When you're most productive, in your local time"
    class="gl-h-full gl-flex gl-flex-col"
  >
    <RebasedCard variant="warning" class="gl-flex gl-items-center gl-gap-5 gl-mb-5">
      <template v-if="busiest">
        <div class="gl-text-size-h1-xl gl-leading-42">{{ busiest.part.icon }}</div>
        <div>
          <div class="gl-text-base gl-leading-20 gl-text-subtle">You're most active in the</div>
          <div class="gl-text-500-fixed gl-leading-28 gl-font-bold gl-text-strong">
            {{ busiest.part.name }}
          </div>
          <div class="gl-text-sm gl-leading-16 gl-text-subtle">
            Busiest hour: {{ formatHour(busiest.hour.hour) }},
            {{ busiest.hour.contributions }} contributions
          </div>
        </div>
      </template>
      <div v-else class="gl-text-base gl-leading-20 gl-text-subtle">
        No contributions in {{ gitlabYear }} to read your hours from.
      </div>
    </RebasedCard>

    <template v-if="busiest">
      <div class="gl-flex-1 gl-min-h-26">
        <VChart :theme="theme" :option="chartOption" autoresize class="gl-w-full gl-h-full" />
      </div>

      <div class="gl-grid gl-grid-cols-4 gl-gap-3 gl-mt-5">
        <RebasedCard v-for="part in parts" :key="part.name" padding="compact" class="gl-text-center">
          <div class="gl-text-500-fixed gl-leading-28 gl-mb-2">{{ part.icon }}</div>
          <div class="gl-text-base gl-leading-20 gl-font-bold gl-text-strong">{{ part.contributions }}</div>
        </RebasedCard>
      </div>
    </template>
  </RebasedCard>
</template>

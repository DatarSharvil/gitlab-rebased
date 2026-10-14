<script setup lang="ts">
import { BarChart, PieChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TitleComponent, TooltipComponent } from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { computed } from 'vue';
import VChart from 'vue-echarts';
import { tooltipShell } from '../components/charts';
import { useChartColors, useChartTheme } from '../components/composables/useChartColors';
import { useDarkMode } from '../components/composables/useDarkMode';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import { html } from '../components/tooltip';
import { type ActivitySources, type DayPart, dayPartOf, timeOfDayFigures } from '../figures/activity';
import { useFadeIn } from './useFadeIn';

const props = defineProps<ActivitySources & { gitlabYear: string }>();

use([CanvasRenderer, PieChart, BarChart, TitleComponent, TooltipComponent, LegendComponent, GridComponent]);

type AxisTooltipParams = { dataIndex: number; value: number }[];

useFadeIn('container', 0.2);
const isDark = useDarkMode();
const colors = useChartColors();
const theme = useChartTheme();

const figures = computed(() => timeOfDayFigures(props, props.gitlabYear));

const PART_STYLE: Record<DayPart, { name: string; icon: string; bar: string; barDark?: string }> = {
  night: { name: 'Night', icon: '🌙', bar: '#737373', barDark: '#525252' },
  morning: { name: 'Morning', icon: '🌅', bar: '#fca326' },
  afternoon: { name: 'Afternoon', icon: '☀️', bar: '#fc6d26' },
  evening: { name: 'Evening', icon: '🌆', bar: '#6b4fbb' },
};

const PEAK_BAR = '#fc6d26';

const parts = computed(() =>
  figures.value.parts.map((part) => ({ ...PART_STYLE[part.part], contributions: part.contributions })),
);

const busiestPart = computed(() => PART_STYLE[figures.value.busiestPart]);

const barColor = (hour: number): string => {
  if (hour === figures.value.peakHour.hour) {
    return PEAK_BAR;
  }
  const style = PART_STYLE[dayPartOf(hour)];
  return isDark.value ? (style.barDark ?? style.bar) : style.bar;
};

const formatHour = (hour: number) => {
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const h = hour % 12 || 12;
  return `${h}${ampm}`;
};

const chartOption = computed(() => ({
  tooltip: {
    trigger: 'axis',
    ...tooltipShell(colors.value),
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
      color: colors.value.axisText,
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
    splitLine: {
      lineStyle: { color: colors.value.axisLine },
    },
  },
  series: [
    {
      data: figures.value.hourly.map((value, hour) => ({ value, itemStyle: { color: barColor(hour) } })),
      type: 'bar',
      barWidth: '60%',
      itemStyle: {
        borderRadius: [4, 4, 0, 0],
      },
      animationDuration: 1500,
      animationEasing: 'elasticOut',
    },
  ],
}));
</script>

<template>
  <div ref="container" class="gl-h-full gl-flex gl-flex-col">
    <div class="gl-mb-5">
      <h2 class="gl-heading-3 gl-mb-2">Peak Hours</h2>
      <p class="gl-text-base gl-leading-20 gl-text-subtle">When you're most productive, in UTC</p>
    </div>

    <RebasedCard surface="warning" radius="xl" class="gl-flex gl-items-center gl-gap-5 gl-mb-6">
      <div class="gl-text-size-h1-xl gl-leading-42">{{ busiestPart.icon }}</div>
      <div>
        <div class="gl-text-base gl-leading-20 gl-text-subtle">You're most active in the</div>
        <div class="gl-text-500-fixed gl-leading-28 gl-font-bold gl-text-strong">
          {{ busiestPart.name }}
        </div>
        <div class="gl-text-sm gl-leading-16 gl-text-subtle">
          Peak at {{ formatHour(figures.peakHour.hour) }} with {{ figures.peakHour.contributions }} contributions
        </div>
      </div>
    </RebasedCard>

    <div class="gl-flex-1 gl-min-h-26">
      <VChart :theme="theme" :option="chartOption" autoresize class="gl-w-full gl-h-full" />
    </div>

    <div class="gl-grid gl-grid-cols-4 gl-gap-3 gl-mt-5">
      <div v-for="part in parts" :key="part.name" class="gl-text-center gl-p-3 gl-rounded-lg gl-bg-strong">
        <div class="gl-text-500-fixed gl-leading-28 gl-mb-2">{{ part.icon }}</div>
        <div class="gl-text-base gl-leading-20 gl-font-bold gl-text-strong">{{ part.contributions }}</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { BarChart, PieChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TitleComponent, TooltipComponent } from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { gsap } from 'gsap';
import { computed, onMounted, ref } from 'vue';
import VChart from 'vue-echarts';
import { foreground, tooltipShell } from '../components/charts';
import { useDarkMode } from '../components/composables/useDarkMode';
import { html } from '../components/tooltip';
import { type ActivitySources, type DayPart, dayPartOf, timeOfDayFigures } from '../figures/activity';

use([CanvasRenderer, PieChart, BarChart, TitleComponent, TooltipComponent, LegendComponent, GridComponent]);

// `trigger: "axis"` hands the formatter one entry per series at the hovered index.
type AxisTooltipParams = { dataIndex: number; value: number }[];

const props = defineProps<ActivitySources & { gitlabYear: string }>();

const containerRef = ref<HTMLElement | null>(null);
const isDark = useDarkMode();

const figures = computed(() => timeOfDayFigures(props, props.gitlabYear));

/** How each stretch of the day reads and draws, where the module names only the stretch. */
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

// The part an hour belongs to comes from the module, so the bars and the four totals beneath them
// cannot disagree about where the morning starts.
const barColour = (hour: number): string => {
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

// Chart options
const chartOption = computed(() => ({
  tooltip: {
    trigger: 'axis',
    ...tooltipShell(isDark.value),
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
      color: foreground('insight', isDark.value),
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
      lineStyle: { color: isDark.value ? 'rgba(115, 115, 115, 0.2)' : 'rgba(156, 163, 175, 0.1)' },
    },
  },
  series: [
    {
      data: figures.value.hourly.map((value, hour) => ({ value, itemStyle: { color: barColour(hour) } })),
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

onMounted(() => {
  if (containerRef.value) {
    gsap.fromTo(
      containerRef.value,
      { opacity: 0, y: 30 },
      { opacity: 1, y: 0, duration: 0.8, ease: 'power2.out', delay: 0.2 },
    );
  }
});
</script>

<template>
  <div ref="containerRef" class="p-6 h-full flex flex-col">
    <div class="mb-4">
      <h2 class="text-xl font-bold text-neutral-900 dark:text-white mb-1">Peak Hours</h2>
      <p class="text-sm text-neutral-500 dark:text-neutral-400">When you're most productive, in UTC</p>
    </div>

    <!-- Peak time highlight -->
    <div
      class="flex items-center gap-4 mb-6 p-4 bg-gradient-to-r from-orange-500/10 to-amber-500/10 rounded-xl border border-orange-200 dark:border-orange-800"
    >
      <div class="text-4xl">{{ busiestPart.icon }}</div>
      <div>
        <div class="text-sm text-neutral-500 dark:text-neutral-400">You're most active in the</div>
        <div class="text-lg font-bold text-neutral-900 dark:text-white">
          {{ busiestPart.name }}
        </div>
        <div class="text-xs text-neutral-500 dark:text-neutral-400">
          Peak at {{ formatHour(figures.peakHour.hour) }} with {{ figures.peakHour.contributions }} contributions
        </div>
      </div>
    </div>

    <!-- Hour chart -->
    <div class="flex-1 min-h-[200px]">
      <VChart :option="chartOption" autoresize class="w-full h-full" />
    </div>

    <!-- Time of day breakdown -->
    <div class="grid grid-cols-4 gap-2 mt-4">
      <div v-for="part in parts" :key="part.name" class="text-center p-2 rounded-lg bg-neutral-100 dark:bg-neutral-800">
        <div class="text-lg mb-1">{{ part.icon }}</div>
        <div class="text-sm font-bold text-neutral-900 dark:text-white">{{ part.contributions }}</div>
      </div>
    </div>
  </div>
</template>

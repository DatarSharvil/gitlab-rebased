<script setup lang="ts">
import { HeatmapChart } from 'echarts/charts';
import { GridComponent, TitleComponent, TooltipComponent, VisualMapComponent } from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { gsap } from 'gsap';
import { computed, onMounted, ref } from 'vue';
import VChart from 'vue-echarts';
import { foreground, tooltipShell } from '../components/charts';
import { useDarkMode } from '../components/composables/useDarkMode';
import { html } from '../components/tooltip';
import { type ActivitySources, weekdayFigures } from '../figures/activity';

use([CanvasRenderer, HeatmapChart, TitleComponent, TooltipComponent, GridComponent, VisualMapComponent]);

// Each heatmap cell is a [slot, weekday, contributions] triple, as `heatmapData` below lays it out.
type HeatmapCellParams = { value: [number, number, number] };

const props = defineProps<ActivitySources & { gitlabYear: string }>();

const containerRef = ref<HTMLElement | null>(null);
const isDark = useDarkMode();

const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const hours = ['12AM', '3AM', '6AM', '9AM', '12PM', '3PM', '6PM', '9PM'];

const figures = computed(() => weekdayFigures(props, props.gitlabYear));

const heatmapData = computed(() => figures.value.cells.map((cell) => [cell.slot, cell.weekday, cell.contributions]));

// A grid of nothing still needs a scale to be drawn against.
const maxValue = computed(() => Math.max(figures.value.peakCell, 1));

const busiestDay = computed(() => days[figures.value.busiestWeekday.weekday]);

const chartOption = computed(() => ({
  tooltip: {
    position: 'top',
    ...tooltipShell(isDark.value),
    formatter: (params: HeatmapCellParams) => {
      const hour = hours[params.value[0]];
      const day = days[params.value[1]];
      return html`${day} ${hour}: ${params.value[2]} contributions`;
    },
  },
  grid: {
    top: '10%',
    left: '15%',
    right: '10%',
    bottom: '15%',
  },
  xAxis: {
    type: 'category',
    data: hours,
    splitArea: { show: true },
    axisLabel: { color: foreground('insight', isDark.value), fontSize: 11 },
    axisLine: { show: false },
    axisTick: { show: false },
  },
  yAxis: {
    type: 'category',
    data: days,
    splitArea: { show: true },
    axisLabel: { color: foreground('insight', isDark.value), fontSize: 11 },
    axisLine: { show: false },
    axisTick: { show: false },
  },
  visualMap: {
    min: 0,
    max: maxValue.value,
    calculable: false,
    orient: 'horizontal',
    left: 'center',
    bottom: '0%',
    show: false,
    inRange: {
      color: isDark.value
        ? ['#1a1a1a', '#5c2c1e', '#8b4513', '#c2410c', '#fc6d26', '#fca326']
        : ['#fff5f0', '#fde8e0', '#fcd1c2', '#fca86a', '#fc6d26', '#e24329'],
    },
  },
  series: [
    {
      type: 'heatmap',
      data: heatmapData.value,
      label: {
        show: true,
        formatter: (params: HeatmapCellParams) => (params.value[2] > 0 ? params.value[2] : ''),
        color: isDark.value ? '#e5e5e5' : '#fff',
        fontSize: 10,
      },
      emphasis: {
        itemStyle: {
          shadowBlur: 10,
          shadowColor: isDark.value ? 'rgba(255, 255, 255, 0.3)' : 'rgba(0, 0, 0, 0.5)',
        },
      },
      itemStyle: {
        borderRadius: 4,
        borderWidth: 2,
        borderColor: isDark.value ? '#171717' : '#fff',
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
      { opacity: 1, y: 0, duration: 0.8, ease: 'power2.out', delay: 0.3 },
    );
  }
});
</script>

<template>
  <div ref="containerRef" class="p-6 h-full flex flex-col">
    <div class="flex items-start justify-between mb-4">
      <div>
        <h2 class="text-xl font-bold text-neutral-900 dark:text-white mb-1">Weekly Activity Pattern</h2>
        <p class="text-sm text-neutral-500 dark:text-neutral-400">When you work during the week, in UTC</p>
      </div>
      <div class="text-right">
        <div class="text-sm text-neutral-500 dark:text-neutral-400">Busiest day</div>
        <div class="text-lg font-bold text-indigo-600 dark:text-indigo-400">{{ busiestDay }}</div>
      </div>
    </div>

    <div class="flex-1 min-h-[250px]">
      <VChart :option="chartOption" autoresize class="w-full h-full" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { LineChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TitleComponent, TooltipComponent } from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { computed, onMounted, ref } from 'vue';
import VChart from 'vue-echarts';
import { legend, tooltipShell } from '../components/charts';
import { useChartColors, useChartTheme } from '../components/composables/useChartColors';
import { useDarkMode } from '../components/composables/useDarkMode';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import { type ActivitySources, type MonthlyFigures, monthlyFigures } from '../figures/activity';
import { useFadeIn } from './useFadeIn';

const props = defineProps<ActivitySources & { gitlabYear: string }>();

use([CanvasRenderer, LineChart, TitleComponent, TooltipComponent, GridComponent, LegendComponent]);

useFadeIn('container', 0.4);
const isDark = useDarkMode();
const colors = useChartColors();
const theme = useChartTheme();
const isLoading = ref(true);

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const TREND_EMOJI: Record<MonthlyFigures['trend'], string> = { up: '📈', down: '📉', stable: '➡️' };

const figures = computed(() => monthlyFigures(props, props.gitlabYear));

const chartOption = computed(() => {
  const hasEpics = figures.value.epicsClosed.some((count) => count > 0);
  const legendData = hasEpics ? ['MRs Merged', 'Issues Closed', 'Epics Closed'] : ['MRs Merged', 'Issues Closed'];

  return {
    tooltip: {
      trigger: 'axis',
      ...tooltipShell(colors.value),
    },
    legend: legend({ color: colors.value.axisText, series: legendData }),
    grid: {
      left: '3%',
      right: '4%',
      bottom: '15%',
      top: '10%',
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      data: months,
      axisLabel: { color: colors.value.axisText },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      axisLabel: { color: colors.value.axisText },
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: {
        lineStyle: { color: colors.value.axisLine },
      },
    },
    series: [
      {
        name: 'MRs Merged',
        type: 'line',
        smooth: true,
        data: figures.value.mergeRequestsMerged,
        lineStyle: { width: 3, color: '#fc6d26' },
        itemStyle: { color: '#fc6d26' },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: isDark.value ? 'rgba(252, 109, 38, 0.4)' : 'rgba(252, 109, 38, 0.3)' },
              { offset: 1, color: 'rgba(252, 109, 38, 0)' },
            ],
          },
        },
        symbol: 'circle',
        symbolSize: 8,
        animationDuration: 2000,
        animationEasing: 'cubicOut',
      },
      {
        name: 'Issues Closed',
        type: 'line',
        smooth: true,
        data: figures.value.issuesClosed,
        lineStyle: { width: 3, color: '#6b4fbb' },
        itemStyle: { color: '#6b4fbb' },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: isDark.value ? 'rgba(107, 79, 187, 0.4)' : 'rgba(107, 79, 187, 0.3)' },
              { offset: 1, color: 'rgba(107, 79, 187, 0)' },
            ],
          },
        },
        symbol: 'circle',
        symbolSize: 8,
        animationDuration: 2000,
        animationEasing: 'cubicOut',
        animationDelay: 300,
      },
      ...(hasEpics
        ? [
            {
              name: 'Epics Closed',
              type: 'line',
              smooth: true,
              data: figures.value.epicsClosed,
              lineStyle: { width: 3, color: '#1aaa55' },
              itemStyle: { color: '#1aaa55' },
              areaStyle: {
                color: {
                  type: 'linear',
                  x: 0,
                  y: 0,
                  x2: 0,
                  y2: 1,
                  colorStops: [
                    {
                      offset: 0,
                      color: isDark.value ? 'rgba(26, 170, 85, 0.4)' : 'rgba(26, 170, 85, 0.3)',
                    },
                    { offset: 1, color: 'rgba(26, 170, 85, 0)' },
                  ],
                },
              },
              symbol: 'circle',
              symbolSize: 8,
              animationDuration: 2000,
              animationEasing: 'cubicOut',
              animationDelay: 600,
            },
          ]
        : []),
    ],
  };
});

onMounted(() => {
  setTimeout(() => {
    isLoading.value = false;
  }, 100);
});
</script>

<template>
  <div ref="container" class="gl-h-full">
    <RebasedCard
      title="Monthly Momentum"
      description="Your delivery pace throughout the year"
      class="gl-h-full gl-flex gl-flex-col"
    >
      <template #actions>
        <div class="gl-flex gl-items-center gl-gap-5">
          <div class="gl-text-right">
            <div class="gl-text-base gl-leading-20 gl-text-subtle">Best month</div>
            <div class="gl-text-500-fixed gl-leading-28 gl-font-bold gl-text-feedback-success">
              {{ months[figures.bestMonth.month] }}
            </div>
          </div>
          <div class="gl-text-size-h-display gl-leading-36">{{ TREND_EMOJI[figures.trend] }}</div>
        </div>
      </template>

      <div class="gl-flex-1 gl-min-h-26">
        <div v-if="isLoading" class="gl-w-full gl-h-full gl-flex gl-items-end gl-justify-between gl-gap-3 gl-p-5">
          <div
            v-for="i in 12"
            :key="i"
            class="gl-flex-1 gl-animate-skeleton-loader gl-rounded-t-base"
            :style="{ height: `${20 + Math.random() * 60}%` }"
          ></div>
        </div>
        <VChart v-else :theme="theme" :option="chartOption" autoresize class="gl-w-full gl-h-full" />
      </div>
    </RebasedCard>
  </div>
</template>

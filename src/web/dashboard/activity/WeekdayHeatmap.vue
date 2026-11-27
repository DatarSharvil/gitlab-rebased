<script setup lang="ts">
import { HeatmapChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { computed } from 'vue';
import VChart from 'vue-echarts';
import { useChart } from '../../components/composables/useChart';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import { html } from '../../components/tooltip';
import { type ActivitySources, weekdayFigures } from '../../figures/activity';

const props = defineProps<ActivitySources & { gitlabYear: string }>();

const { chart, theme } = useChart([HeatmapChart, TooltipComponent, GridComponent]);

type HeatmapCellParams = { value: [number, number, number] };

const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const hours = ['12AM', '3AM', '6AM', '9AM', '12PM', '3PM', '6PM', '9PM'];

const figures = computed(() => weekdayFigures(props, props.gitlabYear));

const maxValue = computed(() => Math.max(figures.value.peakCell, 1));

const heatmapData = computed(() => {
  const ramp = chart.value.ramp(7);
  return figures.value.cells.map((cell) => ({
    value: [cell.slot, cell.weekday, cell.contributions],
    itemStyle: chart.value.valueFill(cell.contributions / maxValue.value, ramp, { markPx: 22 }),
  }));
});

const busiestDay = computed(() => days[figures.value.busiestWeekday.weekday]);

const chartOption = computed(() => ({
  tooltip: {
    position: 'top',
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
    axisLabel: { fontSize: 11 },
    axisLine: { show: false },
    axisTick: { show: false },
  },
  yAxis: {
    type: 'category',
    data: days,
    axisLabel: { fontSize: 11 },
    axisLine: { show: false },
    axisTick: { show: false },
  },
  series: [
    {
      type: 'heatmap',
      data: heatmapData.value,
      label: {
        show: true,
        formatter: (params: HeatmapCellParams) => (params.value[2] > 0 ? params.value[2] : ''),
        fontSize: 10,
        color: chart.value.tokens.text,
      },
      emphasis: {
        itemStyle: { borderColor: chart.value.tokens.text, borderWidth: 1.5 },
      },
      itemStyle: { borderColor: chart.value.tokens.card, borderWidth: 1 },
      animationDuration: 1500,
      animationEasing: 'elasticOut',
    },
  ],
}));
</script>

<template>
  <RebasedCard
    variant="unboxed"
    title="Weekly activity pattern"
    description="When you work during the week, in UTC"
    class="gl-h-full gl-flex gl-flex-col"
  >
    <template #actions>
      <div class="gl-text-right">
        <div class="gl-text-base gl-leading-20 gl-text-subtle">Busiest day</div>
        <div class="gl-text-500-fixed gl-leading-28 gl-font-bold gl-text-feedback-info">{{ busiestDay }}</div>
      </div>
    </template>

    <div class="gl-flex-1 gl-min-h-31">
      <VChart :theme="theme" :option="chartOption" autoresize class="gl-w-full gl-h-full" />
    </div>
  </RebasedCard>
</template>

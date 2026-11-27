<script setup lang="ts">
import { LineChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { computed, onMounted, ref } from 'vue';
import VChart from 'vue-echarts';
import CapabilityNotice from '../../components/CapabilityNotice.vue';
import { lineTrend } from '../../components/charts';
import { useChart } from '../../components/composables/useChart';
import { MONTH_ABBREVIATIONS } from '../../components/months';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import { type ActivitySources, type MonthlyFigures, monthlyFigures } from '../../figures/activity';
import ContributionMix from './ContributionMix.vue';

const props = defineProps<ActivitySources & { gitlabYear: string }>();

const { chart, theme } = useChart([LineChart, TooltipComponent, GridComponent, LegendComponent]);

const isLoading = ref(true);

const TREND_EMOJI: Record<MonthlyFigures['trend'], string> = { up: '📈', down: '📉', stable: '➡️' };

const figures = computed(() => monthlyFigures(props, props.gitlabYear));

const chartOption = computed(() => {
  const lines = [
    { name: 'Merge requests merged', data: figures.value.mergeRequestsMerged },
    { name: 'Issues closed', data: figures.value.issuesClosed },
    ...(figures.value.epicsClosed.some((count) => count > 0)
      ? [{ name: 'Epics closed', data: figures.value.epicsClosed }]
      : []),
  ];
  const colors = chart.value.categorical(lines.length);
  return lineTrend({
    categories: MONTH_ABBREVIATIONS,
    zoom: false,
    series: lines.map((line, i) => ({ ...line, color: colors[i] })),
  });
});

onMounted(() => {
  setTimeout(() => {
    isLoading.value = false;
  }, 100);
});
</script>

<template>
  <RebasedCard
    variant="unboxed"
    title="Monthly momentum"
    description="Your delivery pace throughout the year"
    class="gl-h-full gl-flex gl-flex-col"
  >
    <template #actions>
      <div class="gl-flex gl-items-center gl-gap-5">
        <div class="gl-text-right">
          <div class="gl-text-base gl-leading-20 gl-text-subtle">Best month</div>
          <div class="gl-text-500-fixed gl-leading-28 gl-font-bold gl-text-feedback-success">
            {{ MONTH_ABBREVIATIONS[figures.bestMonth.month] }}
          </div>
        </div>
        <div class="gl-text-right">
          <div class="gl-text-base gl-leading-20 gl-text-subtle">Busiest month</div>
          <div v-if="figures.busiestMonth !== null" class="gl-text-500-fixed gl-leading-28 gl-font-bold gl-text-strong">
            {{ MONTH_ABBREVIATIONS[figures.busiestMonth] }}
          </div>
          <CapabilityNotice v-else capability="activityEvents" layout="inline" />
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

  <ContributionMix v-bind="props" class="lg:gl-col-span-2" />
</template>

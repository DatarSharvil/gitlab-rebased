<script setup lang="ts">
import { PieChart } from 'echarts/charts';
import { LegendComponent, TooltipComponent } from 'echarts/components';
import { format } from 'echarts/core';
import { computed } from 'vue';
import VChart from 'vue-echarts';
import CapabilityNotice from '../../components/CapabilityNotice.vue';
import { useChart } from '../../components/composables/useChart';
import RebasedCard from '../../components/rebased/RebasedCard.vue';
import { html } from '../../components/tooltip';
import { type ActivitySources, contributionMix, MIX_SLICES, type MixSlice } from '../../figures/activity';

const props = defineProps<ActivitySources & { gitlabYear: string }>();

const { chart, theme } = useChart([PieChart, TooltipComponent, LegendComponent]);

const NAMES: Record<MixSlice, string> = {
  pushed: 'Pushes',
  commented: 'Comments',
  approved: 'Approvals',
  mergeRequestMerged: 'Merges',
  rest: 'Everything else',
};

type SliceParams = { name: string; value: number; percent: number };

const mix = computed(() => contributionMix(props, props.gitlabYear));

const chartOption = computed(() => {
  const colors = chart.value.categorical(MIX_SLICES.length);
  return {
    tooltip: {
      trigger: 'item',
      formatter: ({ name, value, percent }: SliceParams) =>
        html`${name}: ${format.addCommas(value)} (${Math.round(percent)}%)`,
    },
    legend: { bottom: 0, left: 'center' },
    series: [
      {
        type: 'pie',
        radius: ['42%', '70%'],
        center: ['50%', '46%'],
        minShowLabelAngle: 18,
        label: {
          position: 'inside',
          formatter: ({ percent }: SliceParams) => `${Math.round(percent)}%`,
          color: chart.value.tokens.text,
          fontSize: 11,
        },
        data: (mix.value ?? []).map(({ slice, contributions }) => {
          const index = MIX_SLICES.indexOf(slice);
          return {
            name: NAMES[slice],
            value: contributions,
            itemStyle: {
              ...chart.value.seriesFill(colors[index], { index }),
              borderColor: chart.value.tokens.card,
              borderWidth: 2,
            },
          };
        }),
      },
    ],
  };
});
</script>

<template>
  <RebasedCard
    v-if="mix === null || mix.length > 0"
    variant="unboxed"
    title="Contribution mix"
    :description="`What your ${gitlabYear} contributions were made of`"
    class="gl-h-full gl-flex gl-flex-col"
  >
    <CapabilityNotice v-if="mix === null" capability="activityEvents" />
    <div v-else class="gl-flex-1 gl-min-h-31">
      <VChart :theme="theme" :option="chartOption" autoresize class="gl-w-full gl-h-full" />
    </div>
  </RebasedCard>
</template>

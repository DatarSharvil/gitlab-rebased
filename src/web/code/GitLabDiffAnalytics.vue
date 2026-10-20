<script setup lang="ts">
import type { EChartsOption } from 'echarts';
import { BarChart } from 'echarts/charts';
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  ToolboxComponent,
  TooltipComponent,
} from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { computed } from 'vue';
import VChart from 'vue-echarts';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../components/CapabilityNotice.vue';
import { asAxisRows, axisTooltip, legend, toolbox, tooltipShell } from '../components/charts';
import { useChartColors, useChartTheme } from '../components/composables/useChartColors';
import { type ProjectPathRecord, useRecordFilter } from '../components/composables/useRecordFilter';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import RebasedStat from '../components/rebased/RebasedStat.vue';
import { statGridClasses } from '../components/rebased/stat';
import { type LanguageSource, languageTally } from '../figures/languageTally';
import CalculationTooltip from './CalculationTooltip.vue';
import { diffImpact, languageShare } from './diffImpact';
import RoleProjectFilter from './RoleProjectFilter.vue';

const props = defineProps<{
  publicAssignedMergeRequests: (LanguageSource & ProjectPathRecord)[];
  publicAuthoredMergeRequests: (LanguageSource & ProjectPathRecord)[];
  publicReviewedMergeRequests: (LanguageSource & ProjectPathRecord)[];
  capabilities: RunCapabilities;
}>();

use([CanvasRenderer, BarChart, TooltipComponent, GridComponent, LegendComponent, DataZoomComponent, ToolboxComponent]);

const colors = useChartColors();
const theme = useChartTheme();

const {
  role,
  roleOptions,
  project,
  projectOptions,
  records: mergeRequests,
} = useRecordFilter({
  byRole: () => ({
    authored: props.publicAuthoredMergeRequests,
    reviewed: props.publicReviewedMergeRequests,
    assigned: props.publicAssignedMergeRequests,
  }),
});

const languages = computed(() => languageTally(mergeRequests.value));

const topLanguages = computed(() => languages.value.slice(0, 10));

const stackTotals = computed(() => topLanguages.value.map((stat) => stat.lines));

const fileTypeChartOption = computed<EChartsOption>(() => ({
  color: [colors.value.change.additions, colors.value.change.deletions],
  textStyle: { color: colors.value.text },
  toolbox: toolbox({ color: colors.value.icon, zoomAxis: 'y' }),
  dataZoom: [{ type: 'inside', orient: 'vertical' }],
  tooltip: {
    trigger: 'axis',
    ...tooltipShell(colors.value),
    axisPointer: { type: 'shadow' },
    formatter: (params) => axisTooltip(asAxisRows(params), (value) => Number(value).toLocaleString()),
  },
  legend: legend({ color: colors.value.axisText, place: 'top-left' }),
  grid: { left: '3%', right: '6%', bottom: '3%', top: 40, containLabel: true },
  xAxis: {
    type: 'value',
    axisLabel: { color: colors.value.axisText, formatter: (val: number) => Number(val).toLocaleString() },
  },
  yAxis: {
    type: 'category',
    // echarts starts a category axis at the bottom; these are ranked, so the first is the top.
    inverse: true,
    data: topLanguages.value.map((stat) => stat.name),
    axisLabel: { color: colors.value.axisText },
  },
  series: [
    ...fileTypeChartSeries.value.map((series) => ({
      name: series.name,
      type: 'bar' as const,
      stack: 'lines',
      itemStyle: { borderRadius: 4, borderWidth: 1, borderColor: colors.value.surface },
      data: series.data,
    })),
    {
      type: 'bar' as const,
      stack: 'lines',
      silent: true,
      tooltip: { show: false },
      data: stackTotals.value.map(() => 0),
      itemStyle: { color: 'transparent' },
      label: {
        show: true,
        position: 'right',
        fontSize: 13,
        fontWeight: 900,
        color: colors.value.text,
        formatter: ({ dataIndex }: { dataIndex: number }) => stackTotals.value[dataIndex].toLocaleString(),
      },
    },
  ],
}));

const fileTypeChartSeries = computed(() => [
  {
    name: 'Additions',
    data: topLanguages.value.map((stat) => stat.additions),
  },
  {
    name: 'Deletions',
    data: topLanguages.value.map((stat) => stat.deletions),
  },
]);

const totalImpact = computed(() => diffImpact(mergeRequests.value));

const languageBands = computed(() => languageShare(languages.value));
</script>

<template>
  <RebasedCard title="Merge request diff stats">
    <template v-if="capabilities.diffStats" #filters>
      <RoleProjectFilter
        v-model:role="role"
        v-model:project="project"
        :role-options="roleOptions"
        :project-options="projectOptions"
      />
    </template>
    <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" />
    <template v-else>
      <div :class="[statGridClasses(3), 'gl-mb-7']">
        <RebasedStat
          title="Total changes"
          :value="totalImpact.total"
          unit="lines"
          :description="`across ${mergeRequests.length} merge requests`"
          count-up
        />
        <RebasedStat title="Languages" :value="languages.length" description="in the files changed" count-up />
        <RebasedStat
          title="Code churn"
          :value="totalImpact.additionShare"
          :decimal-places="1"
          unit="%"
          description="additions vs deletions"
          count-up
        >
          <template #unit>
            <CalculationTooltip
              title="Code churn ratio"
              methodology="Ratio of additions to total changes (additions + deletions). Higher percentages indicate more new code than removed code."
              source="https://swimm.io/learn/developer-experience/how-to-measure-code-churn-why-it-matters-and-4-ways-to-reduce-it#:~:text=The%20code%20churn%20rate%20is,code%20within%20that%20time%20frame."
            >
              ratio
            </CalculationTooltip>
          </template>
        </RebasedStat>
      </div>

      <div>
        <h3 class="gl-heading-4">Language distribution</h3>
        <div class="gl-mb-5 gl-relative gl-h-6 gl-rounded-full gl-overflow-hidden gl-bg-strong">
          <div
            v-for="(lang, index) in languageBands"
            :key="index"
            class="gl-absolute gl-h-full gl-transition-all"
            :style="{ backgroundColor: lang.color, left: `${lang.offset}%`, width: `${lang.share}%` }"
            :title="`${lang.language}: ${lang.share.toFixed(1)}%`"
          ></div>
        </div>
        <div class="gl-flex gl-flex-wrap gl-gap-4 gl-mb-5">
          <div
            v-for="(lang, index) in languageBands.slice(0, 5)"
            :key="index"
            class="gl-flex gl-items-center gl-gap-3 gl-text-base gl-leading-20"
          >
            <div class="gl-w-3 gl-h-3 gl-rounded-full" :style="{ backgroundColor: lang.color }"></div>
            <span class="gl-text-default">{{ lang.language }} {{ lang.share.toFixed(1) }}%</span>
          </div>
          <div v-if="languageBands.length > 5" class="gl-text-base gl-leading-20 gl-text-subtle">
            + {{ languageBands.length - 5 }} more
          </div>
        </div>

        <div class="gl-h-48">
          <VChart :theme="theme" :option="fileTypeChartOption" autoresize class="gl-w-full gl-h-full" />
        </div>
      </div>
    </template>
  </RebasedCard>
</template>

<script setup lang="ts">
import { TreemapChart } from 'echarts/charts';
import { TitleComponent, TooltipComponent } from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { computed } from 'vue';
import VChart from 'vue-echarts';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../components/CapabilityNotice.vue';
import { tooltipShell } from '../components/charts';
import { useChartColors, useChartTheme } from '../components/composables/useChartColors';
import { useDarkMode } from '../components/composables/useDarkMode';
import RebasedCard from '../components/rebased/RebasedCard.vue';
import { html } from '../components/tooltip';
import { type LanguageSource, languageTally } from './languageTally';
import { useFadeIn } from './useFadeIn';

const props = defineProps<{
  publicAuthoredMergeRequests: LanguageSource[];
  capabilities: RunCapabilities;
}>();

use([CanvasRenderer, TreemapChart, TitleComponent, TooltipComponent]);

type TreemapTooltipParams = { name: string; value: number; data: { lines: number } };

useFadeIn('container', 0.5);
const isDark = useDarkMode();
const colors = useChartColors();
const theme = useChartTheme();

const languageData = computed(() => languageTally(props.publicAuthoredMergeRequests));

const topLanguage = computed(() => languageData.value[0] ?? null);

const totalFiles = computed(() => {
  return languageData.value.reduce((sum, lang) => sum + lang.files, 0);
});

const chartOption = computed(() => {
  if (languageData.value.length === 0) {
    return {
      title: {
        text: 'No language data available',
        left: 'center',
        top: 'center',
        textStyle: { color: colors.value.axisText },
      },
    };
  }

  return {
    tooltip: {
      ...tooltipShell(colors.value),
      formatter: (params: TreemapTooltipParams) => {
        const percent = ((params.value / totalFiles.value) * 100).toFixed(1);
        return html`<strong>${params.name}</strong><br />${params.value.toLocaleString()} files (${percent}%)<br />${params.data.lines.toLocaleString()}
          lines`;
      },
    },
    series: [
      {
        type: 'treemap',
        data: languageData.value.map((lang) => ({
          name: lang.name,
          value: lang.files,
          lines: lang.lines,
          itemStyle: {
            color: lang.color,
            borderColor: colors.value.surface,
            borderWidth: 2,
            gapWidth: 2,
          },
        })),
        roam: false,
        nodeClick: false,
        breadcrumb: { show: false },
        label: {
          show: true,
          formatter: '{b}',
          fontSize: 12,
          fontWeight: 'bold',
          color: '#fff',
          textShadowColor: isDark.value ? 'rgba(0,0,0,0.7)' : 'rgba(0,0,0,0.5)',
          textShadowBlur: 4,
        },
        upperLabel: { show: false },
        itemStyle: {
          borderRadius: 6,
        },
        levels: [
          {
            itemStyle: {
              borderWidth: 0,
              gapWidth: 4,
            },
          },
        ],
        animationDuration: 1500,
        animationEasing: 'cubicOut',
      },
    ],
  };
});
</script>

<template>
  <div ref="container" class="gl-h-full">
    <RebasedCard
      title="Languages Used"
      description="Your code by programming language"
      class="gl-h-full gl-flex gl-flex-col"
    >
      <template v-if="topLanguage" #actions>
        <div class="gl-text-right">
          <div class="gl-text-base gl-leading-20 gl-text-subtle">Top language</div>
          <div class="gl-flex gl-items-center gl-gap-3 gl-justify-end">
            <div class="gl-w-4 gl-h-4 gl-rounded-full" :style="{ backgroundColor: topLanguage.color }"></div>
            <span class="gl-text-500-fixed gl-leading-28 gl-font-bold gl-text-strong">
              {{ topLanguage.name }}
            </span>
          </div>
        </div>
      </template>
      <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" />
      <template v-else>
        <div class="gl-flex-1 gl-min-h-34">
          <VChart :theme="theme" :option="chartOption" autoresize class="gl-w-full gl-h-full" />
        </div>

        <div class="gl-mt-5 gl-flex gl-flex-wrap gl-gap-3">
          <div
            v-for="lang in languageData.slice(0, 6)"
            :key="lang.name"
            class="gl-flex gl-items-center gl-gap-2-5 gl-px-3 gl-py-2 gl-rounded-full gl-bg-strong gl-text-sm gl-leading-16"
          >
            <div class="gl-w-3 gl-h-3 gl-rounded-full" :style="{ backgroundColor: lang.color }"></div>
            <span class="gl-text-default">{{ lang.name }}</span>
            <span class="gl-text-subtle">{{ ((lang.files / totalFiles) * 100).toFixed(0) }}%</span>
          </div>
        </div>
      </template>
    </RebasedCard>
  </div>
</template>

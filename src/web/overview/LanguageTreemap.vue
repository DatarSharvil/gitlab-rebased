<script setup lang="ts">
import { TreemapChart } from 'echarts/charts';
import { TitleComponent, TooltipComponent } from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { gsap } from 'gsap';
import { computed, onMounted, ref } from 'vue';
import VChart from 'vue-echarts';
import type { RunCapabilities } from '~/shared/capabilities';
import CapabilityNotice from '../components/CapabilityNotice.vue';
import { tooltipShell } from '../components/charts';
import { useDarkMode } from '../components/composables/useDarkMode';
import { html } from '../components/tooltip';
import { type LanguageSource, languageTally } from './languageTally';

use([CanvasRenderer, TreemapChart, TitleComponent, TooltipComponent]);

// `data` echoes back the series entry built below, which carries `lines`.
type TreemapTooltipParams = { name: string; value: number; data: { lines: number } };

const props = defineProps<{
  // A language is content, so it is read off public merge requests: the page itemises them and
  // there is no route from here to a private one.
  publicAuthoredMergeRequests: LanguageSource[];
  capabilities: RunCapabilities;
}>();

const containerRef = ref<HTMLElement | null>(null);
const isDark = useDarkMode();

const languageData = computed(() => languageTally(props.publicAuthoredMergeRequests));

// Top language
const topLanguage = computed(() => {
  if (languageData.value.length === 0) return null;
  return languageData.value[0];
});

// Total files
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
        textStyle: { color: '#9ca3af' },
      },
    };
  }

  return {
    tooltip: {
      ...tooltipShell(isDark.value),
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
          files: lang.files,
          lines: lang.lines,
          itemStyle: {
            color: lang.color,
            borderColor: isDark.value ? '#171717' : '#fff',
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

onMounted(() => {
  if (containerRef.value) {
    gsap.fromTo(
      containerRef.value,
      { opacity: 0, y: 30 },
      { opacity: 1, y: 0, duration: 0.8, ease: 'power2.out', delay: 0.5 },
    );
  }
});
</script>

<template>
  <div ref="containerRef" class="p-6 h-full flex flex-col">
    <div class="flex items-start justify-between mb-4">
      <div>
        <h2 class="text-xl font-bold text-neutral-900 dark:text-white mb-1">Languages Used</h2>
        <p class="text-sm text-neutral-500 dark:text-neutral-400">Your code by programming language</p>
      </div>
      <div v-if="topLanguage" class="text-right">
        <div class="text-sm text-neutral-500 dark:text-neutral-400">Top language</div>
        <div class="flex items-center gap-2 justify-end">
          <div class="w-3 h-3 rounded-full" :style="{ backgroundColor: topLanguage.color }"></div>
          <span class="text-lg font-bold text-neutral-900 dark:text-white">
            {{ topLanguage.name }}
          </span>
        </div>
      </div>
    </div>
    <CapabilityNotice v-if="!capabilities.diffStats" capability="diffStats" />
    <template v-else>
      <div class="flex-1 min-h-[280px]">
        <VChart :option="chartOption" autoresize class="w-full h-full" />
      </div>

      <!-- Language legend -->
      <div class="mt-4 flex flex-wrap gap-2">
        <div
          v-for="lang in languageData.slice(0, 6)"
          :key="lang.name"
          class="flex items-center gap-1.5 px-2 py-1 rounded-full bg-neutral-100 dark:bg-neutral-800 text-xs"
        >
          <div class="w-2.5 h-2.5 rounded-full" :style="{ backgroundColor: lang.color }"></div>
          <span class="text-neutral-700 dark:text-neutral-300">{{ lang.name }}</span>
          <span class="text-neutral-500">{{ ((lang.files / totalFiles) * 100).toFixed(0) }}%</span>
        </div>
      </div>
    </template>
  </div>
</template>

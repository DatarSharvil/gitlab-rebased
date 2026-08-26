<script setup lang="ts">
import { computed, ref, onMounted } from "vue";
import VChart from "vue-echarts";
import { use } from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { GaugeChart, BarChart } from "echarts/charts";
import { TitleComponent, TooltipComponent, GridComponent } from "echarts/components";
import { gsap } from "gsap";
import type { z } from "zod";
import { mean, median, mergeRequestDurationsInHours } from "../../utils/mergeRequestDurations";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";

use([CanvasRenderer, GaugeChart, BarChart, TitleComponent, TooltipComponent, GridComponent]);

type MergeRequests = z.infer<typeof mergeRequestsSchema>;

const props = defineProps<{
  authoredMergeRequests: MergeRequests;
  reviewedMergeRequests: MergeRequests;
}>();

const containerRef = ref<HTMLElement | null>(null);
const isDark = ref(false);

// Calculate time to merge for authored MRs
/**
 * Time from opening to merge for the user's authored merge requests.
 *
 * There used to be a `< 720` hour filter here described as removing outliers. It
 * was doing something else: silently excluding every merge request that took
 * over a month, so "MRs merged" under-reported and anyone with long-running work
 * saw a figure computed on a subset of it. A median needs no outlier protection —
 * resisting outliers is what a median is — so the cap is gone and the count is
 * now every merged merge request.
 */
const mergeTimeStats = computed(() => {
  const mergeTimes = mergeRequestDurationsInHours(props.authoredMergeRequests);

  if (mergeTimes.length === 0) {
    return { avg: 0, median: 0, fastest: 0, slowest: 0, count: 0 };
  }

  return {
    avg: mean(mergeTimes),
    median: median(mergeTimes),
    fastest: mergeTimes[0],
    slowest: mergeTimes[mergeTimes.length - 1],
    count: mergeTimes.length,
  };
});

// Calculate review turnaround (time from MR creation to first review)
/**
 * How many merge requests the user reviewed.
 *
 * This panel used to sit next to an "avg review time" figure computed as half
 * the time from opening to merge, capped at a week, falling back to the current
 * clock for anything unmerged — so it changed between page loads and bore no
 * relation to how long a review took. There is no review timestamp in the data
 * the CLI collects, so the figure has been removed rather than estimated. The
 * count is real.
 */
const reviewsGiven = computed(
  () =>
    props.reviewedMergeRequests.publicMergeRequests.length +
    props.reviewedMergeRequests.privateMergeRequests.length
);

// Format hours into human readable
const formatDuration = (hours: number) => {
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  if (hours < 24) return `${Math.round(hours)}h`;
  const days = Math.floor(hours / 24);
  const remainingHours = Math.round(hours % 24);
  if (remainingHours === 0) return `${days}d`;
  return `${days}d ${remainingHours}h`;
};

// Speed rating based on median merge time
const speedRating = computed(() => {
  const hours = mergeTimeStats.value.median;
  if (hours === 0) return { label: "N/A", color: "#9ca3af", score: 0 };
  if (hours < 4) return { label: "Lightning", color: "#1aaa55", score: 95 };
  if (hours < 12) return { label: "Fast", color: "#1f75cb", score: 80 };
  if (hours < 24) return { label: "Quick", color: "#6b4fbb", score: 65 };
  if (hours < 48) return { label: "Steady", color: "#fca326", score: 50 };
  if (hours < 96) return { label: "Moderate", color: "#fc6d26", score: 35 };
  return { label: "Thorough", color: "#e24329", score: 20 };
});

// Gauge chart option
const gaugeOption = computed(() => ({
  series: [
    {
      type: "gauge",
      startAngle: 180,
      endAngle: 0,
      min: 0,
      max: 100,
      center: ["50%", "70%"],
      radius: "100%",
      splitNumber: 5,
      pointer: {
        icon: "triangle",
        length: "60%",
        width: 10,
        offsetCenter: [0, "-10%"],
        itemStyle: {
          color: speedRating.value.color,
        },
      },
      axisLine: {
        lineStyle: {
          width: 20,
          color: [
            [0.2, "#e24329"],
            [0.4, "#fc6d26"],
            [0.6, "#fca326"],
            [0.8, "#1f75cb"],
            [1, "#1aaa55"],
          ],
        },
      },
      axisTick: {
        show: false,
      },
      splitLine: {
        show: false,
      },
      axisLabel: {
        show: false,
      },
      detail: {
        fontSize: 20,
        fontWeight: "bold",
        offsetCenter: [0, "20%"],
        formatter: () => speedRating.value.label,
        color: speedRating.value.color,
      },
      data: [{ value: speedRating.value.score }],
      animationDuration: 2000,
      animationEasing: "elasticOut",
    },
  ],
}));

// Breakdown bar chart
const breakdownOption = computed(() => ({
  tooltip: {
    trigger: "axis",
    backgroundColor: isDark.value ? "rgba(23, 23, 23, 0.95)" : "rgba(0, 0, 0, 0.8)",
    borderColor: "transparent",
    textStyle: { color: isDark.value ? "#e5e5e5" : "#fff" },
    formatter: (params: any) => {
      return `${params[0].name}: ${formatDuration(params[0].value)}`;
    },
  },
  grid: {
    left: "5%",
    right: "5%",
    top: "10%",
    bottom: "10%",
    containLabel: true,
  },
  xAxis: {
    type: "value",
    show: false,
    max: Math.max(mergeTimeStats.value.slowest, 1),
  },
  yAxis: {
    type: "category",
    data: ["Fastest", "Median", "Average", "Slowest"],
    axisLabel: { color: isDark.value ? "#a3a3a3" : "#9ca3af", fontSize: 11 },
    axisLine: { show: false },
    axisTick: { show: false },
  },
  series: [
    {
      type: "bar",
      data: [
        {
          value: mergeTimeStats.value.fastest,
          itemStyle: { color: "#1aaa55", borderRadius: [0, 4, 4, 0] },
        },
        {
          value: mergeTimeStats.value.median,
          itemStyle: { color: "#1f75cb", borderRadius: [0, 4, 4, 0] },
        },
        {
          value: mergeTimeStats.value.avg,
          itemStyle: { color: "#6b4fbb", borderRadius: [0, 4, 4, 0] },
        },
        {
          value: mergeTimeStats.value.slowest,
          itemStyle: { color: "#fc6d26", borderRadius: [0, 4, 4, 0] },
        },
      ],
      barWidth: "50%",
      label: {
        show: true,
        position: "right",
        formatter: (params: any) => formatDuration(params.value),
        color: isDark.value ? "#a3a3a3" : "#9ca3af",
        fontSize: 11,
      },
      animationDuration: 1500,
      animationEasing: "cubicOut",
    },
  ],
}));

onMounted(() => {
  // Check for dark mode
  isDark.value = document.documentElement.classList.contains('dark');

  // Watch for dark mode changes
  const observer = new MutationObserver(() => {
    isDark.value = document.documentElement.classList.contains('dark');
  });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  if (containerRef.value) {
    gsap.fromTo(
      containerRef.value,
      { opacity: 0, y: 30 },
      { opacity: 1, y: 0, duration: 0.8, ease: "power2.out", delay: 0.6 }
    );
  }
});
</script>

<template>
  <div ref="containerRef" class="p-6 h-full">
    <div class="mb-4">
      <h2 class="text-xl font-bold text-neutral-900 dark:text-white mb-1">
        Merge Speed
      </h2>
      <p class="text-sm text-neutral-500 dark:text-neutral-400">
        How fast your MRs get merged
      </p>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <!-- Gauge -->
      <div class="flex flex-col items-center">
        <div class="w-full h-[180px]">
          <VChart :option="gaugeOption" autoresize class="w-full h-full" />
        </div>
        <div class="text-center mt-2">
          <div class="text-2xl font-bold text-neutral-900 dark:text-white">
            {{ formatDuration(mergeTimeStats.median) }}
          </div>
          <div class="text-sm text-neutral-500 dark:text-neutral-400">
            median time to merge
          </div>
        </div>
      </div>

      <!-- Breakdown -->
      <div class="flex flex-col">
        <div class="flex-1 min-h-[180px]">
          <VChart :option="breakdownOption" autoresize class="w-full h-full" />
        </div>
      </div>
    </div>

    <!-- Stats row -->
    <div class="mt-6 grid grid-cols-2 gap-4">
      <div class="text-center p-3 rounded-lg bg-emerald-50 dark:bg-emerald-900/40">
        <div class="text-lg font-bold text-emerald-600 dark:text-emerald-400">
          {{ mergeTimeStats.count }}
        </div>
        <div class="text-xs text-neutral-500 dark:text-neutral-400">MRs merged</div>
      </div>
      <div class="text-center p-3 rounded-lg bg-orange-50 dark:bg-orange-900/40">
        <div class="text-lg font-bold text-orange-600 dark:text-orange-400">
          {{ reviewsGiven }}
        </div>
        <div class="text-xs text-neutral-500 dark:text-neutral-400">reviews given</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { LineChart } from "echarts/charts";
import { GridComponent, LegendComponent, TitleComponent, TooltipComponent } from "echarts/components";
import { use } from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { gsap } from "gsap";
import { computed, onMounted, ref } from "vue";
import VChart from "vue-echarts";
import type { z } from "zod";
import type { epicsSchema } from "../../node/epics/epics_etl";
import type { issuesSchema } from "../../node/issues/issue_etl";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";

use([CanvasRenderer, LineChart, TitleComponent, TooltipComponent, GridComponent, LegendComponent]);

type MergeRequests = z.infer<typeof mergeRequestsSchema>;
type Issues = z.infer<typeof issuesSchema>;
type Epics = z.infer<typeof epicsSchema>;

const props = defineProps<{
    authoredMergeRequests: MergeRequests;
    reviewedMergeRequests: MergeRequests;
    issues: Issues;
    epics?: Epics;
    gitlabYear: string;
}>();

const containerRef = ref<HTMLElement | null>(null);
const isDark = ref(false);
const isLoading = ref(true);

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Aggregate by month
const monthlyData = computed(() => {
    const mrsCreated = Array(12).fill(0);
    const mrsMerged = Array(12).fill(0);
    const issuesClosed = Array(12).fill(0);
    const epicsClosed = Array(12).fill(0);

    [...props.authoredMergeRequests.publicMergeRequests, ...props.authoredMergeRequests.privateMergeRequests].forEach(
        (mr) => {
            if (mr.createdAt?.startsWith(props.gitlabYear)) {
                const month = parseInt(mr.createdAt.split("-")[1]) - 1;
                mrsCreated[month]++;
            }
            if (mr.mergedAt?.startsWith(props.gitlabYear)) {
                const month = parseInt(mr.mergedAt.split("-")[1]) - 1;
                mrsMerged[month]++;
            }
        },
    );

    [...props.issues.publicIssues, ...props.issues.privateIssues].forEach((issue) => {
        if (issue.closedAt?.startsWith(props.gitlabYear)) {
            const month = parseInt(issue.closedAt.split("-")[1]) - 1;
            issuesClosed[month]++;
        }
    });

    if (props.epics) {
        [...props.epics.publicEpics, ...props.epics.privateEpics].forEach((epic) => {
            if (epic.closedAt?.startsWith(props.gitlabYear)) {
                const month = parseInt(epic.closedAt.split("-")[1]) - 1;
                epicsClosed[month]++;
            }
        });
    }

    return { mrsCreated, mrsMerged, issuesClosed, epicsClosed };
});

// Find best month
const bestMonth = computed(() => {
    const totals = monthlyData.value.mrsMerged.map(
        (v, i) => v + monthlyData.value.issuesClosed[i] + monthlyData.value.epicsClosed[i],
    );
    const maxIdx = totals.indexOf(Math.max(...totals));
    return { month: months[maxIdx], total: totals[maxIdx] };
});

// Calculate trend
const trend = computed(() => {
    const totals = monthlyData.value.mrsMerged;
    const firstHalf = totals.slice(0, 6).reduce((a, b) => a + b, 0);
    const secondHalf = totals.slice(6, 12).reduce((a, b) => a + b, 0);
    if (secondHalf > firstHalf) return { direction: "up", emoji: "📈" };
    if (secondHalf < firstHalf) return { direction: "down", emoji: "📉" };
    return { direction: "stable", emoji: "➡️" };
});

const chartOption = computed(() => {
    const hasEpics = monthlyData.value.epicsClosed.some((count) => count > 0);
    const legendData = hasEpics ? ["MRs Merged", "Issues Closed", "Epics Closed"] : ["MRs Merged", "Issues Closed"];

    return {
        tooltip: {
            trigger: "axis",
            backgroundColor: isDark.value ? "rgba(23, 23, 23, 0.95)" : "rgba(0, 0, 0, 0.8)",
            borderColor: "transparent",
            textStyle: { color: isDark.value ? "#e5e5e5" : "#fff" },
        },
        legend: {
            data: legendData,
            bottom: 0,
            textStyle: { color: isDark.value ? "#a3a3a3" : "#9ca3af" },
        },
        grid: {
            left: "3%",
            right: "4%",
            bottom: "15%",
            top: "10%",
            containLabel: true,
        },
        xAxis: {
            type: "category",
            data: months,
            axisLabel: { color: isDark.value ? "#a3a3a3" : "#9ca3af" },
            axisLine: { show: false },
            axisTick: { show: false },
        },
        yAxis: {
            type: "value",
            axisLabel: { color: isDark.value ? "#a3a3a3" : "#9ca3af" },
            axisLine: { show: false },
            axisTick: { show: false },
            splitLine: {
                lineStyle: { color: isDark.value ? "rgba(115, 115, 115, 0.2)" : "rgba(156, 163, 175, 0.1)" },
            },
        },
        series: [
            {
                name: "MRs Merged",
                type: "line",
                smooth: true,
                data: monthlyData.value.mrsMerged,
                lineStyle: { width: 3, color: "#fc6d26" },
                itemStyle: { color: "#fc6d26" },
                areaStyle: {
                    color: {
                        type: "linear",
                        x: 0,
                        y: 0,
                        x2: 0,
                        y2: 1,
                        colorStops: [
                            { offset: 0, color: isDark.value ? "rgba(252, 109, 38, 0.4)" : "rgba(252, 109, 38, 0.3)" },
                            { offset: 1, color: "rgba(252, 109, 38, 0)" },
                        ],
                    },
                },
                symbol: "circle",
                symbolSize: 8,
                animationDuration: 2000,
                animationEasing: "cubicOut",
            },
            {
                name: "Issues Closed",
                type: "line",
                smooth: true,
                data: monthlyData.value.issuesClosed,
                lineStyle: { width: 3, color: "#6b4fbb" },
                itemStyle: { color: "#6b4fbb" },
                areaStyle: {
                    color: {
                        type: "linear",
                        x: 0,
                        y: 0,
                        x2: 0,
                        y2: 1,
                        colorStops: [
                            { offset: 0, color: isDark.value ? "rgba(107, 79, 187, 0.4)" : "rgba(107, 79, 187, 0.3)" },
                            { offset: 1, color: "rgba(107, 79, 187, 0)" },
                        ],
                    },
                },
                symbol: "circle",
                symbolSize: 8,
                animationDuration: 2000,
                animationEasing: "cubicOut",
                animationDelay: 300,
            },
            ...(hasEpics
                ? [
                      {
                          name: "Epics Closed",
                          type: "line",
                          smooth: true,
                          data: monthlyData.value.epicsClosed,
                          lineStyle: { width: 3, color: "#1aaa55" },
                          itemStyle: { color: "#1aaa55" },
                          areaStyle: {
                              color: {
                                  type: "linear",
                                  x: 0,
                                  y: 0,
                                  x2: 0,
                                  y2: 1,
                                  colorStops: [
                                      {
                                          offset: 0,
                                          color: isDark.value ? "rgba(26, 170, 85, 0.4)" : "rgba(26, 170, 85, 0.3)",
                                      },
                                      { offset: 1, color: "rgba(26, 170, 85, 0)" },
                                  ],
                              },
                          },
                          symbol: "circle",
                          symbolSize: 8,
                          animationDuration: 2000,
                          animationEasing: "cubicOut",
                          animationDelay: 600,
                      },
                  ]
                : []),
        ],
    };
});

onMounted(() => {
    // Check for dark mode
    isDark.value = document.documentElement.classList.contains("dark");

    // Watch for dark mode changes
    const observer = new MutationObserver(() => {
        isDark.value = document.documentElement.classList.contains("dark");
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    if (containerRef.value) {
        gsap.fromTo(
            containerRef.value,
            { opacity: 0, y: 30 },
            { opacity: 1, y: 0, duration: 0.8, ease: "power2.out", delay: 0.4 },
        );
    }

    // Simulate chart loading
    setTimeout(() => {
        isLoading.value = false;
    }, 100);
});
</script>

<template>
    <div ref="containerRef" class="p-6 h-full flex flex-col">
        <div class="flex items-start justify-between mb-4">
            <div>
                <h2 class="text-xl font-bold text-neutral-900 dark:text-white mb-1">Monthly Momentum</h2>
                <p class="text-sm text-neutral-500 dark:text-neutral-400">Your delivery pace throughout the year</p>
            </div>
            <div class="flex items-center gap-4">
                <div class="text-right">
                    <div class="text-sm text-neutral-500 dark:text-neutral-400">Best month</div>
                    <div class="text-lg font-bold text-emerald-600 dark:text-emerald-400">{{ bestMonth.month }}</div>
                </div>
                <div class="text-3xl">{{ trend.emoji }}</div>
            </div>
        </div>

        <div class="flex-1 min-h-[200px]">
            <!-- Skeleton loader -->
            <div v-if="isLoading" class="w-full h-full flex items-end justify-between gap-2 animate-pulse p-4">
                <div
                    v-for="i in 12"
                    :key="i"
                    class="flex-1 bg-neutral-200 dark:bg-neutral-800 rounded-t"
                    :style="{ height: `${20 + Math.random() * 60}%` }"
                ></div>
            </div>
            <VChart v-else :option="chartOption" autoresize class="w-full h-full" />
        </div>
    </div>
</template>

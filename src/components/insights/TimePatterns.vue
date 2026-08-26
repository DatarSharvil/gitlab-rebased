<script setup lang="ts">
import { BarChart, PieChart } from "echarts/charts";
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

use([CanvasRenderer, PieChart, BarChart, TitleComponent, TooltipComponent, LegendComponent, GridComponent]);

type MergeRequests = z.infer<typeof mergeRequestsSchema>;
type Issues = z.infer<typeof issuesSchema>;
type Epics = z.infer<typeof epicsSchema>;

const props = defineProps<{
    authoredMergeRequests: MergeRequests;
    reviewedMergeRequests: MergeRequests;
    issues: Issues;
    epics?: Epics;
}>();

const containerRef = ref<HTMLElement | null>(null);
const isDark = ref(false);

// Extract hours from all activity timestamps
const hourlyData = computed(() => {
    const hours = new Array(24).fill(0);

    const addHour = (dateStr: string | null | undefined) => {
        if (!dateStr) return;
        const date = new Date(dateStr);
        const hour = date.getHours();
        hours[hour]++;
    };

    [...props.authoredMergeRequests.publicMergeRequests, ...props.authoredMergeRequests.privateMergeRequests].forEach(
        (mr) => {
            addHour(mr.createdAt);
            addHour(mr.mergedAt);
        },
    );

    [...props.reviewedMergeRequests.publicMergeRequests, ...props.reviewedMergeRequests.privateMergeRequests].forEach(
        (mr) => {
            addHour(mr.createdAt);
        },
    );

    [...props.issues.publicIssues, ...props.issues.privateIssues].forEach((issue) => {
        addHour(issue.createdAt);
        addHour(issue.closedAt);
    });

    if (props.epics) {
        [...props.epics.publicEpics, ...props.epics.privateEpics].forEach((epic) => {
            addHour(epic.createdAt);
            addHour(epic.closedAt);
        });
    }

    return hours;
});

// Find peak hour
const peakHour = computed(() => {
    const max = Math.max(...hourlyData.value);
    const hour = hourlyData.value.indexOf(max);
    return { hour, count: max };
});

// Format hour
const formatHour = (hour: number) => {
    const ampm = hour >= 12 ? "PM" : "AM";
    const h = hour % 12 || 12;
    return `${h}${ampm}`;
};

// Time of day breakdown
const timeOfDayData = computed(() => {
    const morning = hourlyData.value.slice(6, 12).reduce((a, b) => a + b, 0);
    const afternoon = hourlyData.value.slice(12, 18).reduce((a, b) => a + b, 0);
    const evening = hourlyData.value.slice(18, 24).reduce((a, b) => a + b, 0);
    const night =
        [...hourlyData.value.slice(0, 6), ...hourlyData.value.slice(0, 0)].reduce((a, b) => a + b, 0) +
        hourlyData.value.slice(0, 6).reduce((a, b) => a + b, 0);

    return [
        { name: "Morning (6AM-12PM)", value: morning, icon: "🌅" },
        { name: "Afternoon (12PM-6PM)", value: afternoon, icon: "☀️" },
        { name: "Evening (6PM-12AM)", value: evening, icon: "🌆" },
        { name: "Night (12AM-6AM)", value: night, icon: "🌙" },
    ];
});

// Determine peak time label
const peakTimeLabel = computed(() => {
    const sorted = [...timeOfDayData.value].sort((a, b) => b.value - a.value);
    return sorted[0];
});

// Chart options
const chartOption = computed(() => ({
    tooltip: {
        trigger: "axis",
        backgroundColor: isDark.value ? "rgba(23, 23, 23, 0.95)" : "rgba(0, 0, 0, 0.8)",
        borderColor: "transparent",
        textStyle: { color: isDark.value ? "#e5e5e5" : "#fff" },
        formatter: (params: any) => {
            const hour = params[0].dataIndex;
            return `${formatHour(hour)}: ${params[0].value} contributions`;
        },
    },
    grid: {
        left: "3%",
        right: "4%",
        bottom: "3%",
        top: "10%",
        containLabel: true,
    },
    xAxis: {
        type: "category",
        data: Array.from({ length: 24 }, (_, i) => formatHour(i)),
        axisLabel: {
            color: isDark.value ? "#a3a3a3" : "#9ca3af",
            fontSize: 10,
            interval: 3,
        },
        axisLine: { show: false },
        axisTick: { show: false },
    },
    yAxis: {
        type: "value",
        axisLabel: { show: false },
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: {
            lineStyle: { color: isDark.value ? "rgba(115, 115, 115, 0.2)" : "rgba(156, 163, 175, 0.1)" },
        },
    },
    series: [
        {
            data: hourlyData.value.map((value, index) => ({
                value,
                itemStyle: {
                    color:
                        index === peakHour.value.hour
                            ? "#fc6d26" // GitLab orange for peak
                            : index >= 6 && index < 12
                              ? "#fca326" // Morning - light orange
                              : index >= 12 && index < 18
                                ? "#fc6d26" // Afternoon - GitLab orange
                                : index >= 18
                                  ? "#6b4fbb" // Evening - GitLab purple
                                  : isDark.value
                                    ? "#525252"
                                    : "#737373", // Night - gray (neutral-600/500)
                },
            })),
            type: "bar",
            barWidth: "60%",
            itemStyle: {
                borderRadius: [4, 4, 0, 0],
            },
            animationDuration: 1500,
            animationEasing: "elasticOut",
        },
    ],
}));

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
            { opacity: 1, y: 0, duration: 0.8, ease: "power2.out", delay: 0.2 },
        );
    }
});
</script>

<template>
    <div ref="containerRef" class="p-6 h-full flex flex-col">
        <div class="mb-4">
            <h2 class="text-xl font-bold text-neutral-900 dark:text-white mb-1">Peak Hours</h2>
            <p class="text-sm text-neutral-500 dark:text-neutral-400">When you're most productive</p>
        </div>

        <!-- Peak time highlight -->
        <div
            class="flex items-center gap-4 mb-6 p-4 bg-gradient-to-r from-orange-500/10 to-amber-500/10 rounded-xl border border-orange-200 dark:border-orange-800"
        >
            <div class="text-4xl">{{ peakTimeLabel.icon }}</div>
            <div>
                <div class="text-sm text-neutral-500 dark:text-neutral-400">You're most active in the</div>
                <div class="text-lg font-bold text-neutral-900 dark:text-white">
                    {{ peakTimeLabel.name.split(" ")[0] }}
                </div>
                <div class="text-xs text-neutral-500 dark:text-neutral-400">
                    Peak at {{ formatHour(peakHour.hour) }} with {{ peakHour.count }} contributions
                </div>
            </div>
        </div>

        <!-- Hour chart -->
        <div class="flex-1 min-h-[200px]">
            <VChart :option="chartOption" autoresize class="w-full h-full" />
        </div>

        <!-- Time of day breakdown -->
        <div class="grid grid-cols-4 gap-2 mt-4">
            <div
                v-for="time in timeOfDayData"
                :key="time.name"
                class="text-center p-2 rounded-lg bg-neutral-100 dark:bg-neutral-800"
            >
                <div class="text-lg mb-1">{{ time.icon }}</div>
                <div class="text-sm font-bold text-neutral-900 dark:text-white">{{ time.value }}</div>
            </div>
        </div>
    </div>
</template>

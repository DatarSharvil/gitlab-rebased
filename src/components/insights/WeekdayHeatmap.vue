<script setup lang="ts">
import { HeatmapChart } from "echarts/charts";
import { GridComponent, TitleComponent, TooltipComponent, VisualMapComponent } from "echarts/components";
import { use } from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { gsap } from "gsap";
import { computed, onMounted, ref } from "vue";
import VChart from "vue-echarts";
import type { z } from "zod";
import type { epicsSchema } from "../../node/epics/epics_etl";
import type { issuesSchema } from "../../node/issues/issue_etl";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";

use([CanvasRenderer, HeatmapChart, TitleComponent, TooltipComponent, GridComponent, VisualMapComponent]);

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

const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const hours = ["12AM", "3AM", "6AM", "9AM", "12PM", "3PM", "6PM", "9PM"];

// Build heatmap data: [hour_bucket, day, value]
const heatmapData = computed(() => {
    const data: number[][] = [];
    const matrix = Array.from({ length: 7 }, () => Array(8).fill(0));

    const addData = (dateStr: string | null | undefined) => {
        if (!dateStr) return;
        const date = new Date(dateStr);
        const day = date.getDay();
        const hour = Math.floor(date.getHours() / 3);
        matrix[day][hour]++;
    };

    [...props.authoredMergeRequests.publicMergeRequests, ...props.authoredMergeRequests.privateMergeRequests].forEach(
        (mr) => {
            addData(mr.createdAt);
            addData(mr.mergedAt);
        },
    );

    [...props.reviewedMergeRequests.publicMergeRequests, ...props.reviewedMergeRequests.privateMergeRequests].forEach(
        (mr) => {
            addData(mr.createdAt);
        },
    );

    [...props.issues.publicIssues, ...props.issues.privateIssues].forEach((issue) => {
        addData(issue.createdAt);
        addData(issue.closedAt);
    });

    if (props.epics) {
        [...props.epics.publicEpics, ...props.epics.privateEpics].forEach((epic) => {
            addData(epic.createdAt);
            addData(epic.closedAt);
        });
    }

    for (let day = 0; day < 7; day++) {
        for (let hour = 0; hour < 8; hour++) {
            data.push([hour, day, matrix[day][hour]]);
        }
    }

    return data;
});

const maxValue = computed(() => Math.max(...heatmapData.value.map((d) => d[2]), 1));

// Find busiest day
const busiestDay = computed(() => {
    const dayTotals = Array(7).fill(0);
    heatmapData.value.forEach(([_, day, value]) => {
        dayTotals[day] += value;
    });
    const maxDay = dayTotals.indexOf(Math.max(...dayTotals));
    return { day: days[maxDay], count: dayTotals[maxDay] };
});

const chartOption = computed(() => ({
    tooltip: {
        position: "top",
        backgroundColor: isDark.value ? "rgba(23, 23, 23, 0.95)" : "rgba(0, 0, 0, 0.8)",
        borderColor: "transparent",
        textStyle: { color: isDark.value ? "#e5e5e5" : "#fff" },
        formatter: (params: any) => {
            const hour = hours[params.value[0]];
            const day = days[params.value[1]];
            return `${day} ${hour}: ${params.value[2]} contributions`;
        },
    },
    grid: {
        top: "10%",
        left: "15%",
        right: "10%",
        bottom: "15%",
    },
    xAxis: {
        type: "category",
        data: hours,
        splitArea: { show: true },
        axisLabel: { color: isDark.value ? "#a3a3a3" : "#9ca3af", fontSize: 11 },
        axisLine: { show: false },
        axisTick: { show: false },
    },
    yAxis: {
        type: "category",
        data: days,
        splitArea: { show: true },
        axisLabel: { color: isDark.value ? "#a3a3a3" : "#9ca3af", fontSize: 11 },
        axisLine: { show: false },
        axisTick: { show: false },
    },
    visualMap: {
        min: 0,
        max: maxValue.value,
        calculable: false,
        orient: "horizontal",
        left: "center",
        bottom: "0%",
        show: false,
        inRange: {
            color: isDark.value
                ? ["#1a1a1a", "#5c2c1e", "#8b4513", "#c2410c", "#fc6d26", "#fca326"]
                : ["#fff5f0", "#fde8e0", "#fcd1c2", "#fca86a", "#fc6d26", "#e24329"],
        },
    },
    series: [
        {
            type: "heatmap",
            data: heatmapData.value,
            label: {
                show: true,
                formatter: (params: any) => (params.value[2] > 0 ? params.value[2] : ""),
                color: isDark.value ? "#e5e5e5" : "#fff",
                fontSize: 10,
            },
            emphasis: {
                itemStyle: {
                    shadowBlur: 10,
                    shadowColor: isDark.value ? "rgba(255, 255, 255, 0.3)" : "rgba(0, 0, 0, 0.5)",
                },
            },
            itemStyle: {
                borderRadius: 4,
                borderWidth: 2,
                borderColor: isDark.value ? "#171717" : "#fff",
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
            { opacity: 1, y: 0, duration: 0.8, ease: "power2.out", delay: 0.3 },
        );
    }
});
</script>

<template>
    <div ref="containerRef" class="p-6 h-full flex flex-col">
        <div class="flex items-start justify-between mb-4">
            <div>
                <h2 class="text-xl font-bold text-neutral-900 dark:text-white mb-1">Weekly Activity Pattern</h2>
                <p class="text-sm text-neutral-500 dark:text-neutral-400">When you work during the week</p>
            </div>
            <div class="text-right">
                <div class="text-sm text-neutral-500 dark:text-neutral-400">Busiest day</div>
                <div class="text-lg font-bold text-indigo-600 dark:text-indigo-400">{{ busiestDay.day }}</div>
            </div>
        </div>

        <div class="flex-1 min-h-[250px]">
            <VChart :option="chartOption" autoresize class="w-full h-full" />
        </div>
    </div>
</template>

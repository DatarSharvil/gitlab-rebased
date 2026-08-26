<script setup lang="ts">
import { createPinia } from "pinia";
import { computed, onMounted, ref } from "vue";
import VueApexCharts from "vue3-apexcharts";
import type { z } from "zod";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";
import { useDarkModeStore } from "../stores/darkMode";

const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
onMounted(() => {
    darkModeStore.init();
});

type MergeRequests = z.infer<typeof mergeRequestsSchema>;

type MergeRequest = z.infer<typeof mergeRequestsSchema>["publicMergeRequests"][number];

const props = defineProps<{
    authoredMergeRequests: MergeRequests;
    reviewedMergeRequests: MergeRequests;
    assignedMergeRequests: MergeRequests;
}>();

const viewMode = ref<"daily" | "milestone">("daily");
const showDataLabels = ref(false);
const selectedProject = ref<string>("all");
const selectedType = ref<"authored" | "reviewed" | "assigned">("authored");

const currentMRs = computed(() => {
    const statsMap = {
        assigned: props.assignedMergeRequests,
        reviewed: props.reviewedMergeRequests,
        authored: props.authoredMergeRequests,
    };
    return statsMap[selectedType.value];
});

const projectOptions = computed(() => {
    const options = new Set<string>();
    options.add("all");

    for (const mr of currentMRs.value.publicMergeRequests) {
        options.add(mr.projectFullPath);
    }

    return Array.from(options).sort();
});

const processDailyData = (mrs: MergeRequest[]) => {
    const filteredMRs =
        selectedProject.value === "all" ? mrs : mrs.filter((mr) => mr.projectFullPath === selectedProject.value);

    const dateMap = new Map<string, { additions: number; deletions: number }>();

    for (const mr of filteredMRs) {
        const date = mr.mergedAt ? new Date(mr.mergedAt).toISOString().split("T")[0] : "";
        if (!date) continue; // Skip empty dates

        const current = dateMap.get(date) || { additions: 0, deletions: 0 };
        dateMap.set(date, {
            additions: current.additions + mr.totalLinesAdded,
            deletions: current.deletions + mr.totalLinesDeleted,
        });
    }

    const sortedDates = Array.from(dateMap.keys())
        .filter((date) => date) // Filter out any empty dates
        .sort();

    return {
        dates: sortedDates,
        series: [
            {
                name: "Additions",
                data: sortedDates
                    .map((date) => ({
                        x: date,
                        y: dateMap.get(date)?.additions || 0,
                    }))
                    .filter((item) => item.x && item.y !== null && item.y !== undefined),
            },
            {
                name: "Deletions",
                data: sortedDates
                    .map((date) => ({
                        x: date,
                        y: -(dateMap.get(date)?.deletions || 0),
                    }))
                    .filter((item) => item.x && item.y !== null && item.y !== undefined),
            },
        ],
    };
};

const processMilestoneData = (mrs: MergeRequest[]) => {
    const filteredMRs =
        selectedProject.value === "all" ? mrs : mrs.filter((mr) => mr.projectFullPath === selectedProject.value);

    const milestoneMap = new Map<string, { additions: number; deletions: number }>();

    for (const mr of filteredMRs) {
        if (!mr.milestone) continue; // Skip empty milestones

        const current = milestoneMap.get(mr.milestone) || {
            additions: 0,
            deletions: 0,
        };
        milestoneMap.set(mr.milestone, {
            additions: current.additions + mr.totalLinesAdded,
            deletions: current.deletions + mr.totalLinesDeleted,
        });
    }

    const sortedMilestones = Array.from(milestoneMap.keys())
        .filter((milestone) => milestone) // Filter out any empty milestones
        .sort((a, b) => {
            const numA = Number.parseInt(a);
            const numB = Number.parseInt(b);
            if (!Number.isNaN(numA) && !Number.isNaN(numB)) {
                return numA - numB;
            }
            return a.localeCompare(b);
        });

    return {
        milestones: sortedMilestones,
        series: [
            {
                name: "Additions",
                data: sortedMilestones
                    .map((milestone) => ({
                        x: milestone,
                        y: milestoneMap.get(milestone)?.additions || 0,
                    }))
                    .filter((item) => item.x && item.y !== null && item.y !== undefined),
            },
            {
                name: "Deletions",
                data: sortedMilestones
                    .map((milestone) => ({
                        x: milestone,
                        y: -(milestoneMap.get(milestone)?.deletions || 0),
                    }))
                    .filter((item) => item.x && item.y !== null && item.y !== undefined),
            },
        ],
    };
};

const dailyData = computed(() => processDailyData(currentMRs.value.publicMergeRequests));
const milestoneData = computed(() => processMilestoneData(currentMRs.value.publicMergeRequests));

const baseChartOptions = computed(() => ({
    chart: {
        type: "area" as const,
        stacked: false,
        background: "transparent",
        toolbar: {
            show: true,
            tools: {
                download: false,
                selection: true,
                zoom: true,
                zoomin: true,
                zoomout: true,
                pan: true,
            },
        },
        foreColor: darkModeStore.isDark ? "#e5e7eb" : "#1f2937",
    },
    theme: {
        mode: (darkModeStore.isDark ? "dark" : "light") as "dark" | "light",
    },
    colors: ["#4ade80", "#ef4444"],
    fill: {
        type: "gradient",
        gradient: {
            opacityFrom: 0.6,
            opacityTo: 0.1,
        },
    },
    dataLabels: {
        enabled: showDataLabels.value,
        style: {
            fontSize: "10px",
            fontWeight: "normal",
        },
    },
    stroke: {
        width: 2,
        curve: "smooth" as const,
    },
    yaxis: {
        title: {
            text: "Lines of Code",
        },
        labels: {
            formatter: (value: number) => String(Math.abs(value)),
        },
    },
    tooltip: {
        theme: darkModeStore.isDark ? "dark" : "light",
        shared: true,
        y: {
            formatter: (value: number) => `${Math.abs(value)} lines`,
        },
    },
    legend: {
        position: "bottom" as const,
        horizontalAlign: "center" as const,
        offsetY: 8,
        itemMargin: {
            horizontal: 12,
        },
    },
}));

const dailyChartOptions = computed<ApexCharts.ApexOptions>(() => ({
    ...baseChartOptions.value,
    xaxis: {
        type: "datetime",
        title: {
            text: "Date",
        },
    },
}));

const milestoneChartOptions = computed<ApexCharts.ApexOptions>(() => ({
    ...baseChartOptions.value,
    xaxis: {
        type: "category",
        title: {
            text: "Milestone",
        },
        labels: {
            rotate: -45,
            maxHeight: 100,
        },
    },
}));

const mrsWithoutMilestone = computed(() => currentMRs.value.publicMergeRequests.filter((mr) => !mr.milestone));
</script>

<template>
    <div
        class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-gl-card"
    >
        <div class="flex flex-col gap-4 mb-6">
            <h2 class="text-2xl font-bold text-neutral-900 dark:text-white">Code Impact Timeline</h2>
            <div class="flex flex-wrap gap-4 items-center">
                <!-- Project Filter -->
                <select
                    v-model="selectedProject"
                    class="bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg px-3 py-2 text-sm min-w-[120px] border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200"
                >
                    <option v-for="option in projectOptions" :key="option" :value="option">
                        {{ option === "all" ? "All Projects" : option }}
                    </option>
                </select>

                <!-- MR Type Tabs -->
                <div class="flex rounded-lg bg-neutral-100 dark:bg-neutral-800 p-1">
                    <button
                        v-for="type in ['authored', 'reviewed', 'assigned']"
                        :key="type"
                        :class="[
                            'px-4 py-2 text-sm font-medium rounded-md transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
                            selectedType === type
                                ? 'bg-blue-500 text-white shadow-sm'
                                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-700',
                        ]"
                        @click="selectedType = type as 'authored' | 'reviewed' | 'assigned'"
                    >
                        {{ type.charAt(0).toUpperCase() + type.slice(1) }}
                    </button>
                </div>

                <!-- View Mode Toggle -->
                <div class="flex gap-2">
                    <button
                        :class="[
                            'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
                            viewMode === 'daily'
                                ? 'bg-blue-500 text-white shadow-sm'
                                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-700',
                        ]"
                        @click="viewMode = 'daily'"
                    >
                        Daily
                    </button>
                    <button
                        :class="[
                            'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
                            viewMode === 'milestone'
                                ? 'bg-blue-500 text-white shadow-sm'
                                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-700',
                        ]"
                        @click="viewMode = 'milestone'"
                    >
                        By Milestone
                    </button>
                </div>

                <!-- Data Labels Toggle -->
                <div class="flex items-center">
                    <label class="relative inline-flex items-center cursor-pointer">
                        <input v-model="showDataLabels" type="checkbox" class="sr-only peer" />
                        <div
                            class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
                        ></div>
                        <span class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300 whitespace-nowrap"
                            >Show Labels</span
                        >
                    </label>
                </div>
            </div>
        </div>

        <div class="h-[400px]">
            <VueApexCharts
                v-if="viewMode === 'daily'"
                height="100%"
                :options="dailyChartOptions"
                :series="dailyData.series"
            />
            <VueApexCharts v-else height="100%" :options="milestoneChartOptions" :series="milestoneData.series" />
        </div>

        <div class="text-sm text-neutral-600 dark:text-neutral-400 mt-4">
            <p>
                This chart shows the lines of code added and removed over time. Green areas represent additions, while
                red areas represent deletions.
                {{
                    viewMode === "milestone"
                        ? "Grouped by milestone to show progress across project phases."
                        : "Shown by date to track daily coding activity."
                }}
            </p>
            <p v-if="viewMode === 'milestone' && mrsWithoutMilestone.length > 0" class="mt-2">
                Note: {{ mrsWithoutMilestone.length }} merge requests without milestones are not shown in the milestone
                view.
            </p>
        </div>
    </div>
</template>

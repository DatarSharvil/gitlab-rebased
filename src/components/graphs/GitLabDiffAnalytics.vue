<script setup lang="ts">
import { createPinia } from "pinia";
import { computed, onMounted, ref } from "vue";
import VueApexCharts from "vue3-apexcharts";
import type { z } from "zod";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";
import CalculationTooltip from "../CalculationTooltip.vue";
import CountUp from "../countup/countup.vue";
import { useDarkModeStore } from "../stores/darkMode";
import { languageMap } from "../utils";

const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
onMounted(() => {
    darkModeStore.init();
});

const props = defineProps<{
    assignedMRs: z.infer<typeof mergeRequestsSchema>;
    authoredMRs: z.infer<typeof mergeRequestsSchema>;
    reviewedMRs: z.infer<typeof mergeRequestsSchema>;
}>();

const selectedType = ref<"authored" | "reviewed" | "assigned">("authored");
const includePrivate = ref(false);
const showDataLabels = ref(false);
const selectedProject = ref<string>("all");

const currentStats = computed(() => {
    const statsMap = {
        assigned: props.assignedMRs,
        reviewed: props.reviewedMRs,
        authored: props.authoredMRs,
    };
    return statsMap[selectedType.value];
});

const mergeRequests = computed(() => {
    const stats = currentStats.value;
    const publicMRs =
        selectedProject.value === "all"
            ? stats.publicMergeRequests
            : stats.publicMergeRequests.filter((mr) => mr.projectFullPath === selectedProject.value);

    const privateMRs = selectedProject.value === "all" && includePrivate.value ? stats.privateMergeRequests : [];

    return [...publicMRs, ...privateMRs];
});

const projectOptions = computed(() => {
    const options = new Set<string>();
    options.add("all");

    for (const mr of currentStats.value.publicMergeRequests) {
        options.add(mr.projectFullPath);
    }

    return Array.from(options).sort();
});

type PublicMergeRequest = z.infer<typeof mergeRequestsSchema>["publicMergeRequests"][number];
type PrivateMergeRequest = z.infer<typeof mergeRequestsSchema>["privateMergeRequests"][number];
type MergeRequest = PublicMergeRequest | PrivateMergeRequest;

const hasDiffStats = (mr: MergeRequest): mr is PublicMergeRequest => {
    return "diffStats" in mr && Array.isArray(mr.diffStats);
};

const fileTypeStats = computed(() => {
    const stats = new Map<string, { count: number; additions: number; deletions: number }>();

    for (const mr of mergeRequests.value) {
        if (!hasDiffStats(mr)) continue;
        for (const fileType of mr.fileTypeCounts) {
            const ext = fileType.extension || "_no extension";
            const current = stats.get(ext) ?? {
                count: 0,
                additions: 0,
                deletions: 0,
            };
            stats.set(ext, current);
            current.count += fileType.count;

            for (const diff of mr.diffStats) {
                if (diff.path.endsWith(ext)) {
                    current.additions += diff.additions;
                    current.deletions += diff.deletions;
                }
            }
        }
    }

    return Array.from(stats.entries())
        .map(([ext, data]) => ({
            extension: ext,
            ...data,
            language: languageMap[ext]?.name || ext.slice(1) || "Other",
            color: languageMap[ext]?.color || "#808080",
        }))
        .sort((a, b) => b.count - a.count);
});

const fileTypeChartOptions = computed(() => ({
    chart: {
        type: "bar" as const,
        height: 350,
        stacked: true,
        toolbar: {
            show: true,
        },
        zoom: {
            enabled: true,
        },
        foreColor: darkModeStore.isDark ? "#e5e7eb" : "#1f2937",
    },
    plotOptions: {
        bar: {
            horizontal: true,
            borderRadius: 4,
            dataLabels: {
                total: {
                    enabled: true,
                    style: {
                        fontSize: "13px",
                        fontWeight: 900,
                        color: darkModeStore.isDark ? "#ffffff" : "#000000",
                    },
                },
            },
        },
    },
    stroke: {
        width: 1,
        colors: [darkModeStore.isDark ? "#262626" : "#fff"],
    },
    dataLabels: {
        enabled: showDataLabels.value,
        formatter: (val: number) => val.toLocaleString(),
        style: {
            colors: [darkModeStore.isDark ? "#ffffff" : "#000000"],
        },
    },
    xaxis: {
        categories: fileTypeStats.value.slice(0, 10).map((stat) => stat.language),
        labels: {
            formatter: (val: number) => val.toLocaleString(),
            style: {
                colors: darkModeStore.isDark ? "#d4d4d4" : "#404040",
            },
        },
    },
    yaxis: {
        title: {
            text: undefined,
        },
        labels: {
            style: {
                colors: darkModeStore.isDark ? "#d4d4d4" : "#404040",
            },
        },
    },
    tooltip: {
        theme: darkModeStore.isDark ? "dark" : "light",
        y: {
            formatter: (val: number) => val.toLocaleString(),
        },
    },
    fill: {
        opacity: 1,
        type: "gradient",
        gradient: {
            shade: darkModeStore.isDark ? "dark" : "light",
            type: "horizontal",
            shadeIntensity: 0.25,
            gradientToColors: undefined,
            inverseColors: true,
            opacityFrom: 0.85,
            opacityTo: 0.85,
            stops: [50, 0, 100],
        },
    },
    legend: {
        position: "top" as const,
        horizontalAlign: "left" as const,
        labels: {
            colors: darkModeStore.isDark ? "#d4d4d4" : "#404040",
        },
    },
    colors: ["#4ade80", "#f87171"],
}));

const fileTypeChartSeries = computed(() => [
    {
        name: "Additions",
        data: fileTypeStats.value.slice(0, 10).map((stat) => stat.additions),
    },
    {
        name: "Deletions",
        data: fileTypeStats.value.slice(0, 10).map((stat) => stat.deletions),
    },
]);

const totalImpact = computed(() => {
    let additions = 0;
    let deletions = 0;

    for (const mr of mergeRequests.value) {
        if (!hasDiffStats(mr)) continue;
        for (const diff of mr.diffStats) {
            additions += diff.additions;
            deletions += diff.deletions;
        }
    }

    return {
        additions,
        deletions,
        total: additions + deletions,
        ratio: additions / (additions + deletions),
    };
});

const languageShare = computed(() => {
    const totalChanges = fileTypeStats.value.reduce((sum, stat) => sum + stat.additions + stat.deletions, 0);
    return fileTypeStats.value
        .map((stat) => ({
            language: stat.language,
            color: stat.color,
            percentage: (((stat.additions + stat.deletions) / totalChanges) * 100).toFixed(1),
        }))
        .sort((a, b) => Number.parseFloat(b.percentage) - Number.parseFloat(a.percentage));
});
</script>

<template>
    <div
        class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-gl-card"
    >
        <div class="flex flex-col gap-4 mb-6">
            <h2 class="text-2xl font-bold text-neutral-900 dark:text-white">MR Diff Stats</h2>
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

        <!-- Impact Stats -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
            <div
                class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
            >
                <h3 class="text-sm text-neutral-600 dark:text-neutral-400">Total Changes</h3>
                <p class="mt-2 text-2xl font-bold dark:text-white flex justify-center items-center">
                    <CountUp :end-val="totalImpact.total" :duration="2" />
                    <span class="ml-1">lines</span>
                </p>
                <p class="text-sm text-neutral-600 dark:text-neutral-400">
                    across {{ mergeRequests.length }} merge requests
                </p>
            </div>
            <div
                class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
            >
                <h3 class="text-sm text-neutral-600 dark:text-neutral-400">File Types</h3>
                <p class="mt-2 text-2xl font-bold dark:text-white flex justify-center items-center">
                    <CountUp :end-val="fileTypeStats.length" :duration="2" />
                </p>
                <p class="text-sm text-neutral-600 dark:text-neutral-400">different file extensions</p>
            </div>
            <div
                class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
            >
                <h3 class="text-sm text-neutral-600 dark:text-neutral-400">Code Churn</h3>
                <p class="mt-2 text-2xl font-bold dark:text-white flex justify-center items-center">
                    <CountUp :end-val="totalImpact.ratio * 100" :duration="2" :decimal-places="1" />
                    <span class="ml-1">%</span>
                    <CalculationTooltip
                        title="Code Churn Ratio"
                        methodology="Ratio of additions to total changes (additions + deletions). Higher percentages indicate more new code than removed code."
                        source="https://swimm.io/learn/developer-experience/how-to-measure-code-churn-why-it-matters-and-4-ways-to-reduce-it#:~:text=The%20code%20churn%20rate%20is,code%20within%20that%20time%20frame."
                    >
                        ratio
                    </CalculationTooltip>
                </p>
                <p class="text-sm text-neutral-600 dark:text-neutral-400">additions vs deletions</p>
            </div>
        </div>

        <!-- File Type Distribution -->
        <div class="mb-8 p-4 bg-white dark:bg-neutral-900/50 rounded-lg">
            <h3 class="text-lg font-semibold mb-4 text-neutral-900 dark:text-white">Language Distribution</h3>
            <!-- Language Share Bar -->
            <div class="mb-6 relative h-6 rounded-full overflow-hidden bg-neutral-200 dark:bg-neutral-800">
                <div
                    v-for="(lang, index) in languageShare"
                    :key="index"
                    class="absolute h-full transition-all"
                    :style="{
                        backgroundColor: lang.color,
                        left: languageShare.slice(0, index).reduce((sum, l) => sum + parseFloat(l.percentage), 0) + '%',
                        width: lang.percentage + '%',
                    }"
                    :title="`${lang.language}: ${lang.percentage}%`"
                ></div>
            </div>
            <div class="flex flex-wrap gap-3 mb-6">
                <div
                    v-for="(lang, index) in languageShare.slice(0, 5)"
                    :key="index"
                    class="flex items-center gap-2 text-sm"
                >
                    <div class="w-2.5 h-2.5 rounded-full" :style="{ backgroundColor: lang.color }"></div>
                    <span class="text-neutral-700 dark:text-neutral-300"
                        >{{ lang.language }} {{ lang.percentage }}%</span
                    >
                </div>
                <div v-if="languageShare.length > 5" class="text-sm text-neutral-500 dark:text-neutral-400">
                    + {{ languageShare.length - 5 }} more
                </div>
            </div>

            <VueApexCharts type="bar" height="350" :options="fileTypeChartOptions" :series="fileTypeChartSeries" />
        </div>

        <!-- Collapsible File Type Details -->
    </div>
</template>

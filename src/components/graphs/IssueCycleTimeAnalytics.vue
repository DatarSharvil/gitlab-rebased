<script setup lang="ts">
import { createPinia } from "pinia";
import { computed, onMounted, ref } from "vue";
import VAC from "vue3-apexcharts";
import type { z } from "zod";
import type { epicsSchema } from "../../node/epics/epics_etl";
import type { issuesSchema, publicIssueSchema } from "../../node/issues/issue_etl";
import { useDarkModeStore } from "../stores/darkMode";
import UserTitle from "../UserTitle.vue";

const VueApexCharts = VAC as typeof VAC;
const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
onMounted(() => {
    darkModeStore.init();
});

type Issues = z.infer<typeof issuesSchema>;
type Epics = z.infer<typeof epicsSchema>;

const props = defineProps<{
    instanceUrl: string;
    currentUser: string;
    issues: Issues;
    epics: Epics;
}>();

const itemType = ref<"issues" | "epics">("issues");
const includePrivate = ref(false);
const showDataLabels = ref(false);
const timeUnit = ref<"days" | "weeks" | "months">("days");

const hasPrivateItems = computed(() => {
    if (itemType.value === "issues") {
        return props.issues.privateIssues.length > 0;
    }
    return props.epics.privateEpics.length > 0;
});

const calculateCycleTime = (createdAt: string, closedAt: string | null) => {
    if (!closedAt) return null;
    const created = new Date(createdAt);
    const closed = new Date(closedAt);
    const diffTime = Math.abs(closed.getTime() - created.getTime());

    switch (timeUnit.value) {
        case "days":
            return diffTime / (1000 * 60 * 60 * 24);
        case "weeks":
            return diffTime / (1000 * 60 * 60 * 24 * 7);
        case "months":
            return diffTime / (1000 * 60 * 60 * 24 * 30);
    }
};

const processedData = computed(() => {
    const items =
        itemType.value === "issues"
            ? includePrivate.value
                ? [...props.issues.publicIssues, ...props.issues.privateIssues]
                : props.issues.publicIssues
            : includePrivate.value
              ? [...props.epics.publicEpics, ...props.epics.privateEpics]
              : props.epics.publicEpics;

    const closedItems = items
        .filter((item) => item.closedAt && calculateCycleTime(item.createdAt, item.closedAt))
        .map((item) => {
            const cycleTime = calculateCycleTime(item.createdAt, item.closedAt) || 0;
            const isIssue = "hasEpic" in item;
            const isPublic = "title" in item;

            const dataPoint: DataPoint = {
                date: new Date(item.closedAt || ""),
                cycleTime,
                metadata: {
                    id: "id" in item ? item.id : item.issueId,
                    title: isPublic ? (item as z.infer<typeof publicIssueSchema>).title : "Private Item",
                    url: isPublic ? (item as z.infer<typeof publicIssueSchema>).webUrl : undefined,
                    createdAt: new Date(item.createdAt).toLocaleDateString(),
                    closedAt: new Date(item.closedAt || "").toLocaleDateString(),
                    state: item.state,
                    isPrivate: item.private,
                    ...(isIssue
                        ? {
                              weight: (item as z.infer<typeof publicIssueSchema>).weight,
                              projectName: isPublic
                                  ? (item as z.infer<typeof publicIssueSchema>).projectName
                                  : undefined,
                              hasEpic: (item as z.infer<typeof publicIssueSchema>).hasEpic,
                          }
                        : {}),
                },
            };
            return dataPoint;
        })
        .sort((a, b) => a.date.getTime() - b.date.getTime());

    const movingAverageWindow = 7;
    const movingAverages = closedItems.map((_, index) => {
        const start = Math.max(0, index - movingAverageWindow + 1);
        const window = closedItems.slice(start, index + 1);
        const average = window.reduce((sum, item) => sum + item.cycleTime, 0) / window.length;
        return {
            date: closedItems[index].date,
            cycleTime: average,
            items: window,
        };
    });

    return {
        individual: closedItems,
        movingAverage: movingAverages,
    };
});

type ItemMetadata = {
    id: string;
    title: string;
    url?: string;
    createdAt: string;
    closedAt: string;
    state: string;
    isPrivate: boolean;
    weight?: number | null;
    projectName?: string;
    hasEpic?: boolean;
};

type DataPoint = {
    date: Date;
    cycleTime: number;
    metadata: ItemMetadata;
};

type SelectedIndividualItem = {
    type: "individual";
    data: DataPoint;
    seriesIndex: number;
    dataPointIndex: number;
};

type SelectedAverageItem = {
    type: "average";
    data: {
        date: Date;
        average: number;
        items: DataPoint[];
    };
    seriesIndex: number;
    dataPointIndex: number;
};

type SelectedItem = SelectedIndividualItem | SelectedAverageItem;

const selectedItem = ref<SelectedItem | null>(null);

const chartOptions = computed(() => ({
    chart: {
        type: "scatter" as const,
        height: 350,
        toolbar: {
            show: true,
        },
        zoom: {
            enabled: true,
        },
        foreColor: darkModeStore.isDark ? "#e5e7eb" : "#1f2937",
        events: {
            click: (
                _: MouseEvent | TouchEvent,
                __: unknown,
                config: { seriesIndex: number; dataPointIndex: number },
            ) => {
                if (config.seriesIndex >= 0 && config.dataPointIndex >= 0) {
                    if (config.seriesIndex === 0) {
                        selectedItem.value = {
                            type: "individual",
                            data: processedData.value.individual[config.dataPointIndex],
                            seriesIndex: config.seriesIndex,
                            dataPointIndex: config.dataPointIndex,
                        };
                    } else {
                        const averagePoint = processedData.value.movingAverage[config.dataPointIndex];
                        selectedItem.value = {
                            type: "average",
                            data: {
                                date: averagePoint.date,
                                average: averagePoint.cycleTime,
                                items: averagePoint.items,
                            },
                            seriesIndex: config.seriesIndex,
                            dataPointIndex: config.dataPointIndex,
                        };
                    }
                }
            },
        },
    },
    dataLabels: {
        enabled: showDataLabels.value,
    },
    colors: ["#3B82F6", "#10B981"],
    xaxis: {
        type: "datetime" as const,
        title: {
            text: "Closed Date",
        },
    },
    yaxis: {
        title: {
            text: `Cycle Time (${timeUnit.value})`,
        },
    },
    tooltip: {
        theme: darkModeStore.isDark ? "dark" : "light",
        custom: ({ seriesIndex, dataPointIndex }: { seriesIndex: number; dataPointIndex: number }) => {
            const bgClass = darkModeStore.isDark ? "bg-neutral-800" : "bg-white";
            const textClass = darkModeStore.isDark ? "text-neutral-200" : "text-neutral-600";
            if (seriesIndex === 0) {
                const point = processedData.value.individual[dataPointIndex];
                return `
          <div class="px-3 py-2 ${bgClass} rounded shadow-lg">
            <div class="text-sm ${textClass}">
              ${point.metadata.title}<br>Cycle Time: ${point.cycleTime.toFixed(1)} ${timeUnit.value}
              <br><span class="text-xs italic">Click to see details</span>
            </div>
          </div>
        `;
            }

            const point = processedData.value.movingAverage[dataPointIndex];
            return `
        <div class="px-3 py-2 ${bgClass} rounded shadow-lg">
          <div class="text-sm ${textClass}">
            7-day Average: ${point.cycleTime.toFixed(1)} ${timeUnit.value}
            <br><span class="text-xs italic">Click to see details</span>
          </div>
        </div>
      `;
        },
        shared: false,
        intersect: true,
    },
    legend: {
        position: "bottom" as const,
        horizontalAlign: "center" as const,
    },
}));

const seriesData = computed(() => [
    {
        name: "Individual Items",
        type: "scatter",
        data: processedData.value.individual.map((item) => ({
            x: item.date.getTime(),
            y: Number(item.cycleTime.toFixed(1)),
        })),
    },
    {
        name: "7-day Moving Average",
        type: "line",
        data: processedData.value.movingAverage.map((item) => ({
            x: item.date.getTime(),
            y: Number(item.cycleTime.toFixed(1)),
        })),
    },
]);

const longestCycleTime = computed(() => {
    return processedData.value.individual.reduce((max, item) => Math.max(max, item.cycleTime), 0);
});

const longestCycleTimeItem = computed(() => {
    return processedData.value.individual.find((item) => item.cycleTime === longestCycleTime.value);
});

const shortestCycleTimeItem = computed(() => {
    const value = processedData.value.individual.sort((a, b) => a.cycleTime - b.cycleTime)[0];
    return value;
});
</script>

<template>
    <div
        class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-gl-card"
    >
        <div class="flex flex-col gap-4 mb-6">
            <UserTitle
                :title="`${itemType === 'issues' ? 'Issue' : 'Epic'} Cycle Time`"
                :current-user="currentUser"
                :instance-url="instanceUrl"
            />
            <div class="flex flex-wrap gap-4">
                <!-- Item Type Toggle -->
                <div class="flex gap-2">
                    <button
                        :class="[
                            'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
                            itemType === 'issues'
                                ? 'bg-blue-500 text-white'
                                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
                        ]"
                        @click="itemType = 'issues'"
                    >
                        Issues
                    </button>
                    <button
                        :class="[
                            'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
                            itemType === 'epics'
                                ? 'bg-blue-500 text-white'
                                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
                        ]"
                        @click="itemType = 'epics'"
                    >
                        Epics
                    </button>
                </div>

                <!-- Time Unit Toggle -->
                <div class="flex gap-2">
                    <button
                        v-for="unit in ['days', 'weeks', 'months'] as const"
                        :key="unit"
                        :class="[
                            'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
                            timeUnit === unit
                                ? 'bg-blue-500 text-white'
                                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
                        ]"
                        @click="timeUnit = unit"
                    >
                        {{ unit.charAt(0).toUpperCase() + unit.slice(1) }}
                    </button>
                </div>

                <!-- Data Labels Toggle -->
                <div class="flex items-center">
                    <label class="relative inline-flex items-center cursor-pointer">
                        <input v-model="showDataLabels" type="checkbox" class="sr-only peer" />
                        <div
                            class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
                        ></div>
                        <span class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300">Show Labels</span>
                    </label>
                </div>

                <!-- Privacy Toggle -->
                <div v-if="hasPrivateItems" class="flex items-center">
                    <label class="relative inline-flex items-center cursor-pointer">
                        <input v-model="includePrivate" type="checkbox" class="sr-only peer" />
                        <div
                            class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
                        ></div>
                        <span class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300"
                            >Include Private</span
                        >
                    </label>
                </div>
            </div>
        </div>

        <div class="h-[400px]">
            <VueApexCharts height="100%" :options="chartOptions" :series="seriesData" />
        </div>

        <!-- Selected Item Details -->
        <div v-if="selectedItem" class="mt-6 border-t border-neutral-200 dark:border-neutral-800 pt-6">
            <div class="flex justify-between items-center mb-4">
                <h3 class="text-lg font-semibold text-neutral-900 dark:text-white">
                    {{ selectedItem.type === "individual" ? "Item Details" : "7-day Average Details" }}
                </h3>
                <button
                    class="p-1 text-neutral-400 hover:text-neutral-600 dark:text-neutral-500 dark:hover:text-neutral-300 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                    @click="selectedItem = null"
                >
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M6 18L18 6M6 6l12 12"
                        />
                    </svg>
                </button>
            </div>

            <!-- Individual Item View -->
            <template v-if="selectedItem.type === 'individual'">
                <div class="bg-white dark:bg-neutral-950 rounded-lg shadow-sm p-4">
                    <div class="flex items-center gap-2 mb-4">
                        <h4 class="text-lg font-medium text-neutral-900 dark:text-white">
                            {{ selectedItem.data.metadata.title }}
                        </h4>
                        <span
                            class="px-2 py-1 rounded-full text-xs"
                            :class="
                                selectedItem.data.metadata.state === 'closed'
                                    ? 'bg-green-100 text-green-800'
                                    : 'bg-blue-100 text-blue-800'
                            "
                        >
                            {{ selectedItem.data.metadata.state }}
                        </span>
                    </div>

                    <div class="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                        <div>
                            <div class="text-neutral-500 dark:text-neutral-400">Created</div>
                            <div class="text-neutral-900 dark:text-neutral-200">
                                {{ selectedItem.data.metadata.createdAt }}
                            </div>
                        </div>

                        <div>
                            <div class="text-neutral-500 dark:text-neutral-400">Closed</div>
                            <div class="text-neutral-900 dark:text-neutral-200">
                                {{ selectedItem.data.metadata.closedAt }}
                            </div>
                        </div>

                        <div>
                            <div class="text-neutral-500 dark:text-neutral-400">Cycle Time</div>
                            <div class="text-neutral-900 dark:text-neutral-200 font-medium">
                                {{ selectedItem.data.cycleTime.toFixed(1) }} {{ timeUnit }}
                            </div>
                        </div>

                        <div
                            v-if="
                                selectedItem.data.metadata.weight !== undefined &&
                                selectedItem.data.metadata.weight !== null
                            "
                        >
                            <div class="text-neutral-500 dark:text-neutral-400">Weight</div>
                            <div class="text-neutral-900 dark:text-neutral-200">
                                {{ selectedItem.data.metadata.weight }}
                            </div>
                        </div>

                        <div v-if="selectedItem.data.metadata.projectName">
                            <div class="text-neutral-500 dark:text-neutral-400">Project</div>
                            <div class="text-neutral-900 dark:text-neutral-200">
                                {{ selectedItem.data.metadata.projectName }}
                            </div>
                        </div>

                        <div v-if="selectedItem.data.metadata.hasEpic !== undefined">
                            <div class="text-neutral-500 dark:text-neutral-400">Epic</div>
                            <div class="text-neutral-900 dark:text-neutral-200">
                                {{ selectedItem.data.metadata.hasEpic ? "Yes" : "No" }}
                            </div>
                        </div>
                    </div>

                    <a
                        v-if="selectedItem.data.metadata.url"
                        :href="selectedItem.data.metadata.url"
                        target="_blank"
                        class="mt-4 inline-flex items-center px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-md text-sm transition-colors"
                    >
                        View in GitLab
                        <svg class="w-4 h-4 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                            />
                        </svg>
                    </a>
                </div>
            </template>

            <!-- Average View -->
            <template v-else>
                <div class="bg-white dark:bg-neutral-950 rounded-lg shadow-sm p-4">
                    <div class="mb-4">
                        <div class="text-neutral-500 dark:text-neutral-400">Date</div>
                        <div class="text-xl font-medium text-neutral-900 dark:text-neutral-200">
                            {{ selectedItem.data.date.toLocaleDateString() }}
                        </div>
                    </div>

                    <div class="mb-6">
                        <div class="text-neutral-500 dark:text-neutral-400">7-day Average</div>
                        <div class="text-2xl font-bold text-neutral-900 dark:text-neutral-200">
                            {{ selectedItem.data.average.toFixed(1) }} {{ timeUnit }}
                        </div>
                    </div>

                    <div class="space-y-2">
                        <h5 class="font-medium text-neutral-700 dark:text-neutral-300">Items in average:</h5>
                        <div class="grid gap-2 max-h-60 overflow-y-auto">
                            <div
                                v-for="item in selectedItem.data.items"
                                :key="item.metadata.id"
                                class="bg-white dark:bg-neutral-800 p-3 rounded-lg"
                                :class="{
                                    'cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-700': item.metadata.url,
                                }"
                            >
                                <div class="flex items-center justify-between">
                                    <div class="flex-1 min-w-0">
                                        <a
                                            v-if="item.metadata.url"
                                            :href="item.metadata.url"
                                            target="_blank"
                                            class="font-medium text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 truncate block"
                                        >
                                            {{ item.metadata.title }}
                                            <span class="inline-block ml-1">
                                                <svg
                                                    class="w-3 h-3 inline"
                                                    fill="none"
                                                    stroke="currentColor"
                                                    viewBox="0 0 24 24"
                                                >
                                                    <path
                                                        stroke-linecap="round"
                                                        stroke-linejoin="round"
                                                        stroke-width="2"
                                                        d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                                                    />
                                                </svg>
                                            </span>
                                        </a>
                                        <div v-else class="font-medium text-neutral-900 dark:text-neutral-200 truncate">
                                            {{ item.metadata.title }}
                                        </div>
                                        <div class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                                            {{ item.metadata.createdAt }} - {{ item.metadata.closedAt }}
                                        </div>
                                    </div>
                                    <div class="text-sm text-neutral-500 dark:text-neutral-400 ml-4">
                                        {{ item.cycleTime.toFixed(1) }} {{ timeUnit }}
                                    </div>
                                </div>
                                <div class="flex gap-2 mt-2">
                                    <span
                                        v-if="item.metadata.projectName"
                                        class="text-xs px-2 py-1 bg-neutral-200 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 rounded-full"
                                    >
                                        {{ item.metadata.projectName }}
                                    </span>
                                    <span
                                        v-if="item.metadata.weight"
                                        class="text-xs px-2 py-1 bg-neutral-200 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 rounded-full"
                                    >
                                        Weight: {{ item.metadata.weight }}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </template>
        </div>

        <div class="text-sm text-neutral-600 dark:text-neutral-400 mt-4 flex flex-col gap-2">
            <p>
                This chart shows the cycle time (time from creation to closure) for {{ itemType }}. Each point
                represents an individual item, while the line shows the 7-day moving average.
            </p>
            <p>
                The shortest cycle time was
                <span class="font-bold">
                    {{
                        shortestCycleTimeItem.cycleTime < 1
                            ? "less than 1 day"
                            : `${shortestCycleTimeItem.cycleTime.toFixed(1)} ${timeUnit}`
                    }}
                </span>
                for
                <a
                    :href="shortestCycleTimeItem?.metadata.url"
                    target="_blank"
                    class="text-blue-500 hover:text-blue-600"
                >
                    {{ shortestCycleTimeItem?.metadata.title }}
                </a>
            </p>
            <p>
                The longest cycle time was
                <span class="font-bold"> {{ longestCycleTime.toFixed(1) }} {{ timeUnit }} </span>
                for
                <a :href="longestCycleTimeItem?.metadata.url" target="_blank" class="text-blue-500 hover:text-blue-600">
                    {{ longestCycleTimeItem?.metadata.title }}
                </a>
            </p>
        </div>
    </div>
</template>

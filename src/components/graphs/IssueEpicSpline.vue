<script setup lang="ts">
import { createPinia } from "pinia";
import { computed, onMounted, ref } from "vue";
import VAC from "vue3-apexcharts";
import type { z } from "zod";
import type { epicsSchema, publicEpicSchema } from "../../node/epics/epics_etl";
import type { issuesSchema, publicIssueSchema } from "../../node/issues/issue_etl";
import IssueList from "../IssueList.vue";
import { useDarkModeStore } from "../stores/darkMode";

const VueApexCharts = VAC as typeof VAC;
const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
onMounted(() => {
    darkModeStore.init();
});

type Issues = z.infer<typeof issuesSchema>;
type Epics = z.infer<typeof epicsSchema>;
type Issue = z.infer<typeof publicIssueSchema>;
type Epic = z.infer<typeof publicEpicSchema>;

const props = defineProps<{
    instanceUrl: string;
    currentUser: string;
    issues: Issues;
    epics: Epics;
}>();

const viewMode = ref<"monthly" | "milestone" | "weight">("monthly");
const metricMode = ref<"count" | "lines">("count");
const itemType = ref<"issues" | "epics">("issues");
const includePrivate = ref(false);
const showDataLabels = ref(false);
const showItemsWithoutMilestone = ref(false);

const hasPrivateItems = computed(() => {
    if (itemType.value === "issues") {
        return props.issues.privateIssues.length > 0;
    }
    return props.epics.privateEpics.length > 0;
});

const processMonthlyData = (
    items: Issues | Epics,
    mode: "count" | "lines",
    includePrivate: boolean,
    assignmentType: "Assigned" | "Authored",
) => {
    const monthlyData = new Array(12).fill(0);
    let itemsToProcess = includePrivate
        ? itemType.value === "issues"
            ? [
                  ...filterByAssignmentType((items as Issues).publicIssues, assignmentType),
                  ...filterByAssignmentType((items as Issues).privateIssues as Issue[], assignmentType),
              ]
            : [
                  ...filterByAssignmentType((items as Epics).publicEpics, assignmentType),
                  ...filterByAssignmentType((items as Epics).privateEpics as Epic[], assignmentType),
              ]
        : itemType.value === "issues"
          ? filterByAssignmentType((items as Issues).publicIssues, assignmentType)
          : filterByAssignmentType((items as Epics).publicEpics, assignmentType);

    for (const item of itemsToProcess) {
        const month = new Date(item.createdAt).getMonth();
        if (mode === "count") {
            monthlyData[month]++;
        } else {
            monthlyData[month] += item.commentCounts.reduce(
                (sum: number, count: { numberOfComments: number }) => sum + count.numberOfComments,
                0,
            );
        }
    }
    return monthlyData;
};

const processMilestoneData = (
    items: Issues | Epics,
    mode: "count" | "lines",
    includePrivate: boolean,
    assignmentType: "Assigned" | "Authored",
) => {
    const milestoneMap = new Map<string, number>();
    const itemsToProcess = includePrivate
        ? itemType.value === "issues"
            ? [
                  ...filterByAssignmentType((items as Issues).publicIssues, assignmentType),
                  ...filterByAssignmentType((items as Issues).privateIssues as Issue[], assignmentType),
              ]
            : [
                  ...filterByAssignmentType((items as Epics).publicEpics, assignmentType),
                  ...filterByAssignmentType((items as Epics).privateEpics as Epic[], assignmentType),
              ]
        : itemType.value === "issues"
          ? filterByAssignmentType((items as Issues).publicIssues, assignmentType)
          : filterByAssignmentType((items as Epics).publicEpics, assignmentType);

    for (const item of itemsToProcess) {
        if ("milestone" in item && item.milestone) {
            const currentValue = milestoneMap.get(item.milestone) || 0;
            milestoneMap.set(
                item.milestone,
                currentValue +
                    (mode === "count"
                        ? 1
                        : item.commentCounts.reduce(
                              (sum: number, count: { numberOfComments: number }) => sum + count.numberOfComments,
                              0,
                          )),
            );
        }
    }
    return Array.from(milestoneMap.entries()).sort((a, b) => {
        const numA = Number.parseInt(a[0]);
        const numB = Number.parseInt(b[0]);

        if (!Number.isNaN(numA) && !Number.isNaN(numB)) {
            return numA - numB;
        }

        return a[0].localeCompare(b[0]);
    });
};

const processWeightData = (
    items: Issues | Epics,
    mode: "count" | "lines",
    includePrivate: boolean,
    assignmentType: "Assigned" | "Authored",
) => {
    const weightMap = new Map<number, number>();
    const itemsToProcess = includePrivate
        ? itemType.value === "issues"
            ? [
                  ...filterByAssignmentType((items as Issues).publicIssues, assignmentType),
                  ...filterByAssignmentType((items as Issues).privateIssues as Issue[], assignmentType),
              ]
            : [
                  ...filterByAssignmentType((items as Epics).publicEpics, assignmentType),
                  ...filterByAssignmentType((items as Epics).privateEpics as Epic[], assignmentType),
              ]
        : itemType.value === "issues"
          ? filterByAssignmentType((items as Issues).publicIssues, assignmentType)
          : filterByAssignmentType((items as Epics).publicEpics, assignmentType);

    for (const item of itemsToProcess) {
        if ("weight" in item && item.weight !== null) {
            const currentValue = weightMap.get(item.weight) || 0;
            weightMap.set(
                item.weight,
                currentValue +
                    (mode === "count"
                        ? 1
                        : item.commentCounts.reduce(
                              (sum: number, count: { numberOfComments: number }) => sum + count.numberOfComments,
                              0,
                          )),
            );
        }
    }
    return Array.from(weightMap.entries()).sort((a, b) => a[0] - b[0]);
};

function isIssue(item: Issue | Epic): item is Issue {
    return "issueTypes" in item;
}

function isEpic(item: Issue | Epic): item is Epic {
    return "epicTypes" in item;
}

const filterByAssignmentType = (items: (Issue | Epic)[], assignmentType: "Assigned" | "Authored") => {
    const newItems: (Issue | Epic)[] = [];
    for (const item of items) {
        if (isIssue(item) && item.issueTypes.includes(assignmentType)) {
            newItems.push(item);
        }
        if (isEpic(item) && item.epicTypes.includes(assignmentType)) {
            newItems.push(item);
        }
    }
    return newItems;
};

const monthlyData = computed(() => {
    if (itemType.value === "issues") {
        return {
            assigned: processMonthlyData(props.issues, metricMode.value, includePrivate.value, "Assigned"),
            authored: processMonthlyData(props.issues, metricMode.value, includePrivate.value, "Authored"),
        };
    }
    return {
        assigned: processMonthlyData(props.epics, metricMode.value, includePrivate.value, "Assigned"),
        authored: processMonthlyData(props.epics, metricMode.value, includePrivate.value, "Authored"),
    };
});

const milestoneData = computed(() => {
    if (itemType.value === "issues") {
        return {
            assigned: processMilestoneData(props.issues, metricMode.value, includePrivate.value, "Assigned"),
            authored: processMilestoneData(props.issues, metricMode.value, includePrivate.value, "Authored"),
        };
    }
    return {
        assigned: processMilestoneData(props.epics, metricMode.value, includePrivate.value, "Assigned"),
        authored: processMilestoneData(props.epics, metricMode.value, includePrivate.value, "Authored"),
    };
});

const weightData = computed(() => {
    if (itemType.value === "issues") {
        return {
            assigned: processWeightData(props.issues, metricMode.value, includePrivate.value, "Assigned"),
            authored: processWeightData(props.issues, metricMode.value, includePrivate.value, "Authored"),
        };
    }
    return {
        assigned: processWeightData(props.epics, metricMode.value, includePrivate.value, "Assigned"),
        authored: processWeightData(props.epics, metricMode.value, includePrivate.value, "Authored"),
    };
});

const itemsWithoutMilestone = computed(() => {
    if (itemType.value === "issues") {
        const itemsWithoutMilestone = {
            publicAssigned: props.issues.publicIssues.filter(
                (item) => !item.milestone && item.issueTypes.includes("Assigned"),
            ),
            privateAssigned: props.issues.privateIssues.filter(
                (item) => !item.milestone && item.issueTypes.includes("Assigned"),
            ),
            publicAuthored: props.issues.publicIssues.filter(
                (item) => !item.milestone && item.issueTypes.includes("Authored"),
            ),
            privateAuthored: props.issues.privateIssues.filter(
                (item) => !item.milestone && item.issueTypes.includes("Authored"),
            ),
        };
        return {
            itemsWithoutMilestone,
            hasItemsWithoutMilestone: Object.values(itemsWithoutMilestone).some((items) => items.length > 0),
        };
    }
    return {
        itemsWithoutMilestone: {
            publicAssigned: [],
            privateAssigned: [],
            publicAuthored: [],
            privateAuthored: [],
        },
        hasItemsWithoutMilestone: false,
    };
});

const monthlyChartOptions = computed(
    () =>
        ({
            chart: {
                type: "area",
                height: 350,
                toolbar: {
                    show: true,
                },
                zoom: {
                    enabled: true,
                },
                foreColor: darkModeStore.isDark ? "#e5e7eb" : "#1f2937",
            },
            dataLabels: {
                enabled: showDataLabels.value,
                style: {
                    fontSize: "10px",
                    fontWeight: "normal",
                },
            },
            stroke: {
                curve: "smooth",
                width: 2,
            },
            colors: ["#3B82F6", "#10B981"],
            fill: {
                type: "gradient",
                gradient: {
                    shadeIntensity: 1,
                    opacityFrom: 0.7,
                    opacityTo: 0.3,
                    stops: [0, 90, 100],
                },
            },
            xaxis: {
                categories: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
                title: {
                    text: "Month",
                },
            },
            yaxis: {
                title: {
                    text: metricMode.value === "count" ? `Number of ${itemType.value}` : "Comment Count",
                },
            },
            tooltip: {
                theme: darkModeStore.isDark ? "dark" : "light",
                shared: true,
                intersect: false,
                y: {
                    formatter: (value: number) => {
                        if (metricMode.value === "count") {
                            return value.toFixed(0);
                        }
                        return `${value.toLocaleString()} comments`;
                    },
                },
            },
            legend: {
                position: "bottom",
                horizontalAlign: "center",
                offsetY: 8,
                itemMargin: {
                    horizontal: 12,
                },
            },
        }) satisfies ApexCharts.ApexOptions,
);

const truncateMilestone = (milestone: string) => {
    if (milestone.length > 10) {
        return `${milestone.substring(0, 10)}...`;
    }
    return milestone;
};

const milestoneChartOptions = computed(() => ({
    ...monthlyChartOptions.value,
    xaxis: {
        categories: Array.from(
            new Set([
                ...milestoneData.value.assigned.map(([m]) => truncateMilestone(m)),
                ...milestoneData.value.authored.map(([m]) => truncateMilestone(m)),
            ]),
        ),
        title: {
            text: "Milestone",
        },
        labels: {
            rotate: -45,
            maxHeight: 100,
        },
    },
}));

const weightChartOptions = computed(() => ({
    ...monthlyChartOptions.value,
    xaxis: {
        categories: Array.from(
            new Set([
                ...weightData.value.assigned.map(([w]) => w.toString()),
                ...weightData.value.authored.map(([w]) => w.toString()),
            ]),
        ),
        title: {
            text: "Weight",
        },
        labels: {
            rotate: -45,
            maxHeight: 100,
        },
    },
}));

const monthlySeriesData = computed(() => [
    {
        name: "Assigned",
        data: monthlyData.value.assigned,
    },
    {
        name: "Authored",
        data: monthlyData.value.authored,
    },
]);

const milestoneSeriesData = computed(() => {
    const allMilestones = Array.from(
        new Set([...milestoneData.value.assigned.map(([m]) => m), ...milestoneData.value.authored.map(([m]) => m)]),
    );

    return [
        {
            name: "Assigned",
            data: allMilestones.map(
                (milestone) => milestoneData.value.assigned.find(([m]) => m === milestone)?.[1] || 0,
            ),
        },
        {
            name: "Authored",
            data: allMilestones.map(
                (milestone) => milestoneData.value.authored.find(([m]) => m === milestone)?.[1] || 0,
            ),
        },
    ];
});

const weightSeriesData = computed(() => {
    const allWeights = Array.from(
        new Set([...weightData.value.assigned.map(([w]) => w), ...weightData.value.authored.map(([w]) => w)]),
    );

    return [
        {
            name: "Assigned",
            data: allWeights.map((weight) => weightData.value.assigned.find(([w]) => w === weight)?.[1] || 0),
        },
        {
            name: "Authored",
            data: allWeights.map((weight) => weightData.value.authored.find(([w]) => w === weight)?.[1] || 0),
        },
    ];
});

const milestoneWithMostItems = computed(() => {
    const milestoneWithMostItems = milestoneData.value.assigned.reduce<[string, number]>(
        (acc, curr) => {
            const [milestone, count] = curr;
            if (!acc.length || count > acc[1]) {
                return [milestone, count];
            }
            return acc;
        },
        ["", 0],
    );
    return milestoneWithMostItems;
});

const issueWithMostComments = computed(() => {
    const issueWithMostComments = props.issues.publicIssues.reduce<[Issue | undefined, number]>(
        (acc, curr) => {
            const count = curr.commentCounts.reduce((sum, comment) => sum + comment.numberOfComments, 0);
            if (!acc.length || count > acc[1]) {
                return [curr, count];
            }
            return acc;
        },
        [undefined, 0],
    );
    return issueWithMostComments;
});

const epicWithMostComments = computed(() => {
    const epicWithMostComments = props.epics.publicEpics.reduce<[Epic | undefined, number]>(
        (acc, curr) => {
            const count = curr.commentCounts.reduce((sum, comment) => sum + comment.numberOfComments, 0);
            if (!acc.length || count > acc[1]) {
                return [curr, count];
            }
            return acc;
        },
        [undefined, 0],
    );
    return epicWithMostComments;
});
</script>

<template>
    <div
        class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-gl-card"
    >
        <div class="flex flex-col gap-4 mb-6">
            <h2 class="text-2xl font-bold text-neutral-900 dark:text-white">
                {{ itemType === "issues" ? "Issue" : "Epic" }} Trends
            </h2>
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

                <!-- View Mode Toggle -->
                <div class="flex gap-2">
                    <button
                        :class="[
                            'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
                            viewMode === 'monthly'
                                ? 'bg-blue-500 text-white'
                                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
                        ]"
                        @click="viewMode = 'monthly'"
                    >
                        Monthly
                    </button>
                    <button
                        :class="[
                            'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
                            viewMode === 'milestone'
                                ? 'bg-blue-500 text-white'
                                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
                        ]"
                        @click="viewMode = 'milestone'"
                    >
                        By Milestone
                    </button>
                    <button
                        :class="[
                            'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
                            viewMode === 'weight'
                                ? 'bg-blue-500 text-white'
                                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
                        ]"
                        @click="viewMode = 'weight'"
                    >
                        By Weight
                    </button>
                </div>

                <!-- Metric Mode Toggle -->
                <div class="flex gap-2">
                    <button
                        :class="[
                            'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
                            metricMode === 'count'
                                ? 'bg-blue-500 text-white'
                                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
                        ]"
                        @click="metricMode = 'count'"
                    >
                        Item Count
                    </button>
                    <button
                        :class="[
                            'px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
                            metricMode === 'lines'
                                ? 'bg-blue-500 text-white'
                                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
                        ]"
                        @click="metricMode = 'lines'"
                    >
                        Comment Count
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

                <!-- Privacy Toggle -->
                <div v-if="hasPrivateItems" class="flex items-center">
                    <label class="relative inline-flex items-center cursor-pointer">
                        <input v-model="includePrivate" type="checkbox" class="sr-only peer" />
                        <div
                            class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
                        ></div>
                        <span class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300 whitespace-nowrap"
                            >Include Private</span
                        >
                    </label>
                </div>
            </div>
        </div>

        <div class="h-[400px]">
            <VueApexCharts
                v-if="viewMode === 'monthly'"
                type="area"
                height="100%"
                :options="monthlyChartOptions"
                :series="monthlySeriesData"
            />
            <VueApexCharts
                v-else-if="viewMode === 'milestone'"
                type="area"
                height="100%"
                :options="milestoneChartOptions"
                :series="milestoneSeriesData"
            />
            <VueApexCharts v-else type="area" height="100%" :options="weightChartOptions" :series="weightSeriesData" />
        </div>
        <div class="mt-2 text-sm text-neutral-600 dark:text-neutral-400 flex flex-col gap-2">
            <p>
                This chart shows the
                {{ metricMode === "count" ? "number of " + itemType : "number of comments" }}
                created over time, categorized by your role (assigned or authored).
            </p>
            <p v-if="itemType === 'issues' && viewMode === 'milestone'">
                You created the most issues in the
                <span class="font-bold">
                    {{ milestoneWithMostItems[0] }}
                </span>
                milestone with
                <span class="font-bold">
                    {{ milestoneWithMostItems[1] }}
                </span>
                items.
            </p>
            <p v-if="itemType === 'issues'">
                Your hottest issue was
                <span class="font-bold">
                    <a
                        :href="issueWithMostComments[0]?.webUrl"
                        target="_blank"
                        class="text-blue-500 hover:text-blue-600"
                        >{{ issueWithMostComments[0]?.title }}</a
                    >
                </span>
                with
                <span class="font-bold">
                    {{ issueWithMostComments[1] }}
                </span>
                comments.
            </p>
            <p v-if="itemType === 'epics'">
                Your hottest epic was
                <span class="font-bold">
                    <a
                        :href="epicWithMostComments[0]?.webUrl"
                        target="_blank"
                        class="text-blue-500 hover:text-blue-600"
                        >{{ epicWithMostComments[0]?.title }}</a
                    >
                </span>
                with
                <span class="font-bold">
                    {{ epicWithMostComments[1] }}
                </span>
                comments.
            </p>
        </div>

        <div v-if="viewMode === 'milestone'" class="mt-8 space-y-4">
            <button
                v-if="itemsWithoutMilestone.hasItemsWithoutMilestone"
                class="flex items-center justify-between w-full text-lg font-semibold text-neutral-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400"
                @click="showItemsWithoutMilestone = !showItemsWithoutMilestone"
            >
                <div class="flex flex-row">
                    <span>{{ itemType === "issues" ? "Issues" : "Epics" }} Without Milestone</span>
                    <span class="text-neutral-500 dark:text-neutral-400 ml-2">
                        ({{
                            itemsWithoutMilestone.itemsWithoutMilestone.publicAssigned?.length +
                            itemsWithoutMilestone.itemsWithoutMilestone.privateAssigned?.length +
                            itemsWithoutMilestone.itemsWithoutMilestone.publicAuthored?.length +
                            itemsWithoutMilestone.itemsWithoutMilestone.privateAuthored?.length
                        }})
                    </span>
                </div>
                <svg
                    class="w-6 h-6 transition-transform"
                    :class="{ 'rotate-180': showItemsWithoutMilestone }"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                >
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                </svg>
            </button>
        </div>

        <div v-show="showItemsWithoutMilestone" class="space-y-4">
            <IssueList
                v-if="
                    itemsWithoutMilestone.itemsWithoutMilestone.publicAssigned.length ||
                    itemsWithoutMilestone.itemsWithoutMilestone.privateAssigned.length
                "
                title="Assigned Issues Without Milestone"
                :issues="itemsWithoutMilestone.itemsWithoutMilestone.publicAssigned"
                :private-issues="itemsWithoutMilestone.itemsWithoutMilestone.privateAssigned"
            />
            <IssueList
                v-if="
                    itemsWithoutMilestone.itemsWithoutMilestone.publicAuthored.length ||
                    itemsWithoutMilestone.itemsWithoutMilestone.privateAuthored.length
                "
                title="Authored Issues Without Milestone"
                :issues="itemsWithoutMilestone.itemsWithoutMilestone.publicAuthored"
                :private-issues="itemsWithoutMilestone.itemsWithoutMilestone.privateAuthored"
            />
        </div>
    </div>
</template>

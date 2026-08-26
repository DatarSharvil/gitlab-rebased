<script setup lang="ts">
import { createPinia } from "pinia";
import { computed, onMounted, ref } from "vue";
import type { z } from "zod";
import type { epicsSchema } from "../../node/epics/epics_etl";
import type { issuesSchema } from "../../node/issues/issue_etl";
import CountUp from "../countup/countup.vue";
import { useDarkModeStore } from "../stores/darkMode";
import UserTitle from "../UserTitle.vue";

const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
onMounted(() => {
    darkModeStore.init();
});

type IssueType = "assigned" | "authored";
type ItemType = "Assigned" | "Authored";

function capitalizeType(type: IssueType): ItemType {
    return (type.charAt(0).toUpperCase() + type.slice(1)) as ItemType;
}

type Issue = z.infer<typeof issuesSchema>["publicIssues"][number];
type Epic = z.infer<typeof epicsSchema>["publicEpics"][number];

interface Props {
    selectedType?: IssueType;
    selectedItemType?: "issues" | "epics";
    includePrivate?: boolean;
    filterType?: "month" | "milestone" | "weight";
    instanceUrl: string;
    currentUser: string;
    issues: z.infer<typeof issuesSchema>;
    epics: z.infer<typeof epicsSchema>;
}

const props = withDefaults(defineProps<Props>(), {
    selectedType: "authored",
    selectedItemType: "issues",
    includePrivate: false,
    filterType: "month",
});

const selectedType = ref<IssueType>(props.selectedType);
const selectedItemType = ref<"issues" | "epics">(props.selectedItemType);
const includePrivate = ref(props.includePrivate);
const selectedFilter = ref<string>("");
const filterType = ref<"month" | "milestone" | "weight">(props.filterType);
const isItemOpen = ref<boolean>(false);

const handleItemToggle = (open: boolean) => {
    isItemOpen.value = open;
};

const hasPrivateItems = computed(() => {
    const type = capitalizeType(selectedType.value);
    if (selectedItemType.value === "issues") {
        return (props.issues.privateIssues as Issue[]).some((issue) => issue.issueTypes.includes(type));
    }
    return (props.epics.privateEpics as Epic[]).some((epic) => epic.epicTypes.includes(type));
});

const currentStats = computed(() => {
    const type = capitalizeType(selectedType.value);
    if (selectedItemType.value === "issues") {
        const publicItems = (props.issues.publicIssues as Issue[]).filter((issue) => issue.issueTypes.includes(type));
        const privateItems = includePrivate.value
            ? (props.issues.privateIssues as Issue[]).filter((issue) => issue.issueTypes.includes(type))
            : [];
        return [...publicItems, ...privateItems];
    }
    const publicItems = (props.epics.publicEpics as Epic[]).filter((epic) => epic.epicTypes.includes(type));
    const privateItems = includePrivate.value
        ? (props.epics.privateEpics as Epic[]).filter((epic) => epic.epicTypes.includes(type))
        : [];
    return [...publicItems, ...privateItems];
});

function isIssue(item: Issue | Epic): item is Issue {
    return "issueTypes" in item;
}

function isEpic(item: Issue | Epic): item is Epic {
    return "epicTypes" in item;
}

const items = computed(() => {
    const stats = currentStats.value;
    if (!selectedFilter.value) return stats;

    return stats.filter((item: Issue | Epic) => {
        if (filterType.value === "weight") {
            if (!isIssue(item)) return false;
            return item.weight === Number.parseInt(selectedFilter.value, 10);
        }
        if (filterType.value === "milestone") {
            if (!isIssue(item)) return false;
            return item.milestone === selectedFilter.value;
        }
        const month = new Date(item.createdAt).toLocaleString("default", {
            month: "long",
        });
        return month === selectedFilter.value;
    });
});

const filterOptions = computed(() => {
    const stats = currentStats.value;

    if (filterType.value === "weight" && selectedItemType.value === "issues") {
        return Array.from(
            new Set(
                stats
                    .filter(isIssue)
                    .map((item) => item.weight)
                    .filter((w): w is number => w !== null),
            ),
        )
            .sort((a, b) => a - b)
            .map(String);
    }

    if (filterType.value === "milestone" && selectedItemType.value === "issues") {
        return Array.from(
            new Set(
                stats
                    .filter(isIssue)
                    .map((item) => item.milestone)
                    .filter((m): m is string => m !== null),
            ),
        ).sort();
    }

    const months = [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
    ];

    return Array.from(
        new Set(stats.map((item) => new Date(item.createdAt).toLocaleString("default", { month: "long" }))),
    ).sort((a, b) => months.indexOf(a as string) - months.indexOf(b as string));
});

const stats = computed(() => {
    const totalItems = items.value.length;
    const commentCounts = items.value.reduce(
        (acc: number, item: Issue | Epic) =>
            acc + item.commentCounts.reduce((sum: number, count) => sum + count.numberOfComments, 0),
        0,
    );

    const stateCount = items.value.reduce((acc: Record<string, number>, item: Issue | Epic) => {
        acc[item.state] = (acc[item.state] || 0) + 1;
        return acc;
    }, {});

    const blockingIssuesCount = items.value.filter(
        (item: Issue | Epic) => isIssue(item) && item.hasBlockingIssues,
    ).length;

    const projectsCount = new Set(
        items.value.map((item: Issue | Epic) => (isIssue(item) ? item.projectId : item.groupId)),
    ).size;

    const labels = items.value.reduce((acc: Record<string, number>, item: Issue | Epic) => {
        if (isIssue(item) && item.labels) {
            for (const label of item.labels) {
                acc[label] = (acc[label] || 0) + 1;
            }
        }
        if (isEpic(item) && item.labels) {
            for (const label of item.labels) {
                acc[label] = (acc[label] || 0) + 1;
            }
        }
        return acc;
    }, {});

    const totalWeight =
        selectedItemType.value === "issues"
            ? items.value.reduce((acc: number, item: Issue | Epic) => acc + (isIssue(item) ? item.weight || 0 : 0), 0)
            : null;

    return {
        totalItems,
        commentCounts,
        totalWeight,
        stateCount,
        blockingIssuesCount,
        projectsCount,
        labels,
    };
});

const topLabels = computed(() => {
    return Object.entries(stats.value.labels)
        .sort(([, a], [, b]) => (b as number) - (a as number))
        .slice(0, 5);
});

const groupedItems = computed(() => {
    const grouped = items.value.reduce((acc: Record<string, (Issue | Epic)[]>, item) => {
        const key = isIssue(item) ? item.projectFullPath : item.groupFullPath;
        if (!key) {
            return acc;
        }
        if (!acc[key]) {
            acc[key] = [];
        }
        acc[key].push(item);
        return acc;
    }, {});

    return Object.entries(grouped)
        .sort(([, a], [, b]) => b.length - a.length)
        .map(([path, items]) => ({
            path,
            items: items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
        }));
});

const privateItemCount = computed(
    () => items.value.filter((item) => (isIssue(item) ? !item.projectFullPath : !item.groupFullPath)).length,
);
</script>

<template>
    <div
        class="gl-card p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-gl-card hover:shadow-gl-card-hover transition-shadow duration-300 flex flex-col min-h-0 h-full"
    >
        <div class="flex-none space-y-6">
            <div class="flex flex-col gap-4">
                <UserTitle title="Issues & Epics" :instance-url="props.instanceUrl" :current-user="props.currentUser" />
                <div class="flex flex-wrap gap-3 items-center">
                    <div class="flex rounded-lg bg-neutral-100 dark:bg-neutral-800 p-1">
                        <button
                            v-for="type in ['issues', 'epics']"
                            :key="type"
                            :class="[
                                'px-4 py-2 text-sm font-medium rounded-md transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
                                selectedItemType === type
                                    ? 'bg-blue-500 text-white shadow-sm'
                                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-700',
                            ]"
                            @click="selectedItemType = type as 'issues' | 'epics'"
                        >
                            {{ type.charAt(0).toUpperCase() + type.slice(1) }}
                        </button>
                    </div>

                    <div class="flex rounded-lg bg-neutral-100 dark:bg-neutral-800 p-1">
                        <button
                            v-for="type in ['authored', 'assigned']"
                            :key="type"
                            :class="[
                                'px-4 py-2 text-sm font-medium rounded-md transition-all duration-200 whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
                                selectedType === type
                                    ? 'bg-blue-500 text-white shadow-sm'
                                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-700',
                            ]"
                            @click="selectedType = type as IssueType"
                        >
                            {{ type.charAt(0).toUpperCase() + type.slice(1) }}
                        </button>
                    </div>

                    <div class="flex flex-wrap gap-2">
                        <select
                            v-model="filterType"
                            class="bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg px-3 py-2 text-sm min-w-[100px] border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200"
                            :disabled="selectedItemType === 'epics'"
                        >
                            <option value="month">Month</option>
                            <option value="milestone">Milestone</option>
                            <option value="weight">Weight</option>
                        </select>
                        <select
                            v-model="selectedFilter"
                            class="bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg px-3 py-2 text-sm min-w-[120px] border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200"
                        >
                            <option value="">All</option>
                            <option v-for="option in filterOptions" :key="option" :value="option">
                                {{ option }}
                            </option>
                        </select>
                    </div>

                    <div v-if="hasPrivateItems" class="flex items-center">
                        <label class="relative inline-flex items-center cursor-pointer">
                            <input v-model="includePrivate" type="checkbox" class="sr-only peer" />
                            <div
                                class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
                            ></div>
                            <span
                                class="ms-3 text-sm font-medium text-neutral-700 dark:text-neutral-300 whitespace-nowrap"
                                >Include Private</span
                            >
                        </label>
                    </div>
                </div>
            </div>

            <!-- Stats Grid -->
            <div class="grid grid-cols-3 gap-4">
                <div
                    class="stat-card p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
                >
                    <h3 class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide">
                        {{ selectedItemType.charAt(0).toUpperCase() + selectedItemType.slice(1) }}
                    </h3>
                    <p
                        class="mt-2 text-2xl font-bold text-neutral-900 dark:text-white flex justify-center items-center"
                    >
                        <CountUp :end-val="stats.totalItems" :duration="2" />
                    </p>
                </div>
                <div
                    class="stat-card p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
                >
                    <h3 class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide">
                        Comments
                    </h3>
                    <p
                        class="mt-2 text-2xl font-bold text-neutral-900 dark:text-white flex justify-center items-center"
                    >
                        <CountUp :end-val="stats.commentCounts" :duration="2" />
                    </p>
                </div>
                <div
                    class="stat-card p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
                >
                    <h3 class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide">
                        Projects
                    </h3>
                    <p
                        class="mt-2 text-2xl font-bold text-neutral-900 dark:text-white flex justify-center items-center"
                    >
                        <CountUp :end-val="stats.projectsCount" :duration="2" />
                    </p>
                </div>
            </div>

            <!-- State Distribution & Additional Stats -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div
                    class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg border border-neutral-200 dark:border-neutral-800"
                >
                    <h3 class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide mb-4">
                        State Distribution
                    </h3>
                    <div class="space-y-3">
                        <div
                            v-for="(count, state) in stats.stateCount"
                            :key="state"
                            class="flex items-center justify-between"
                        >
                            <span class="text-sm text-neutral-700 dark:text-neutral-300">{{ state }}</span>
                            <div class="flex items-center gap-2">
                                <div class="w-32 bg-neutral-200 dark:bg-neutral-800 rounded-full h-2">
                                    <div
                                        class="h-2 rounded-full transition-all duration-500"
                                        :class="{
                                            'bg-green-500': state === 'opened',
                                            'bg-red-500': state === 'closed',
                                            'bg-purple-500': state === 'merged',
                                        }"
                                        :style="`width: ${(count / stats.totalItems) * 100}%`"
                                    ></div>
                                </div>
                                <span
                                    class="text-sm font-medium text-neutral-700 dark:text-neutral-300 flex items-center tabular-nums"
                                >
                                    <CountUp :end-val="count" :duration="2" />
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                <div
                    class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg border border-neutral-200 dark:border-neutral-800"
                >
                    <h3 class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide mb-4">
                        Additional Stats
                    </h3>
                    <div class="space-y-4">
                        <div v-if="selectedItemType === 'issues'" class="flex justify-between items-center">
                            <span class="text-sm text-neutral-700 dark:text-neutral-300">Total Weight</span>
                            <span
                                class="text-sm font-medium text-neutral-900 dark:text-white flex items-center tabular-nums"
                            >
                                <CountUp :end-val="stats.totalWeight || 0" :duration="2" />
                            </span>
                        </div>
                        <div class="flex justify-between items-center">
                            <span class="text-sm text-neutral-700 dark:text-neutral-300">Blocking Issues</span>
                            <span
                                class="text-sm font-medium text-neutral-900 dark:text-white flex items-center tabular-nums"
                            >
                                <CountUp :end-val="stats.blockingIssuesCount" :duration="2" />
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Top Labels -->
            <div
                class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg border border-neutral-200 dark:border-neutral-800"
            >
                <h3 class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide mb-4">
                    Top Labels
                </h3>
                <div class="space-y-3">
                    <div v-for="[label, count] in topLabels" :key="label" class="flex items-center justify-between">
                        <span class="text-sm text-neutral-700 dark:text-neutral-300 truncate max-w-[200px]">{{
                            label
                        }}</span>
                        <div class="flex items-center gap-2">
                            <div class="w-32 bg-neutral-200 dark:bg-neutral-800 rounded-full h-2">
                                <div
                                    class="bg-green-500 h-2 rounded-full transition-all duration-500"
                                    :style="`width: ${(count / Math.max(...Object.values(stats.labels))) * 100}%`"
                                ></div>
                            </div>
                            <span
                                class="text-sm font-medium text-neutral-700 dark:text-neutral-300 flex items-center tabular-nums"
                            >
                                <CountUp :end-val="count" :duration="2" />
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Items by Project/Group -->
        <div class="flex-1 min-h-0 mt-6">
            <div class="flex flex-col gap-4">
                <h3 class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide">
                    {{ selectedItemType === "issues" ? "Issues" : "Epics" }} by
                    {{ selectedItemType === "issues" ? "Project" : "Group" }}
                </h3>
            </div>
            <div
                class="overflow-y-auto border border-neutral-200 dark:border-neutral-800 rounded-lg mt-2"
                :class="{
                    'max-h-[10rem]': !isItemOpen,
                    'max-h-[40rem]': isItemOpen,
                }"
            >
                <div
                    v-for="group in groupedItems"
                    :key="group.path"
                    class="border-b border-neutral-200 dark:border-neutral-800 last:border-b-0"
                >
                    <details
                        class="group [&_summary::-webkit-details-marker]:hidden"
                        @toggle="(e: Event) => handleItemToggle((e.target as HTMLDetailsElement).open)"
                    >
                        <summary
                            class="flex items-center justify-between p-3 bg-white dark:bg-neutral-900/50 cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                        >
                            <div class="flex items-center min-w-0">
                                <span class="font-medium text-neutral-900 dark:text-white truncate">{{
                                    group.path
                                }}</span>
                                <span class="ml-2 text-sm text-neutral-500 dark:text-neutral-400 flex-shrink-0">
                                    ({{ group.items.length }})
                                </span>
                            </div>
                            <svg
                                class="w-5 h-5 transition-transform group-open:rotate-180 text-neutral-500 dark:text-neutral-400 flex-shrink-0"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                            >
                                <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    d="M19 9l-7 7-7-7"
                                />
                            </svg>
                        </summary>
                        <div class="p-3 space-y-3 bg-white dark:bg-neutral-950">
                            <div
                                v-for="item in group.items"
                                :key="item.id"
                                class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-md transition-all duration-200"
                            >
                                <div class="flex items-start justify-between">
                                    <div class="flex-1 min-w-0">
                                        <a
                                            :href="item.webUrl"
                                            target="_blank"
                                            rel="noopener"
                                            class="text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 font-medium transition-colors"
                                        >
                                            {{ item.title }}
                                        </a>
                                        <div class="mt-2 flex flex-wrap gap-2">
                                            <span
                                                class="px-2 py-1 text-xs font-medium rounded-full"
                                                :class="{
                                                    'bg-green-100 text-green-700 dark:bg-green-900/50 dark:text-green-300':
                                                        item.state === 'opened',
                                                    'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300':
                                                        item.state === 'closed',
                                                    'bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300':
                                                        item.state === 'merged',
                                                }"
                                            >
                                                {{ item.state }}
                                            </span>
                                            <span
                                                v-if="isIssue(item) && item.weight"
                                                class="px-2 py-1 text-xs font-medium bg-purple-100 text-purple-700 dark:bg-purple-900/50 dark:text-purple-300 rounded-full"
                                            >
                                                Weight: {{ item.weight }}
                                            </span>
                                            <span
                                                v-if="isIssue(item) && item.hasBlockingIssues"
                                                class="px-2 py-1 text-xs font-medium bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300 rounded-full"
                                            >
                                                Blocking
                                            </span>
                                            <span
                                                v-for="label in (item.labels || []).slice(0, 3)"
                                                :key="label"
                                                class="px-2 py-1 text-xs bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300 rounded-full"
                                            >
                                                {{ label }}
                                            </span>
                                        </div>
                                        <div
                                            class="mt-2 text-sm text-neutral-500 dark:text-neutral-400 flex items-center gap-3"
                                        >
                                            <span class="flex items-center gap-1">
                                                <svg
                                                    xmlns="http://www.w3.org/2000/svg"
                                                    class="h-4 w-4"
                                                    fill="none"
                                                    viewBox="0 0 24 24"
                                                    stroke="currentColor"
                                                >
                                                    <path
                                                        stroke-linecap="round"
                                                        stroke-linejoin="round"
                                                        stroke-width="2"
                                                        d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z"
                                                    />
                                                </svg>
                                                {{
                                                    item.commentCounts.reduce(
                                                        (sum, count) => sum + count.numberOfComments,
                                                        0,
                                                    )
                                                }}
                                            </span>
                                            <span class="text-neutral-300 dark:text-neutral-600">|</span>
                                            <span>{{ new Date(item.createdAt).toLocaleDateString() }}</span>
                                            <template v-if="isIssue(item)">
                                                <span class="text-neutral-300 dark:text-neutral-600">|</span>
                                                <a
                                                    :href="`https://gitlab.com/${item.authorUsername}`"
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    class="text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 transition-colors"
                                                >
                                                    @{{ item.authorUsername }}
                                                </a>
                                            </template>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </details>
                </div>

                <div
                    v-if="privateItemCount > 0"
                    class="border-b border-neutral-200 dark:border-neutral-800 last:border-b-0"
                >
                    <div class="flex items-center justify-between p-3 bg-white dark:bg-neutral-900/50">
                        <div class="flex items-center min-w-0">
                            <span class="font-medium text-neutral-900 dark:text-white truncate">
                                {{ selectedItemType === "issues" ? "Private projects" : "Private groups" }}
                            </span>
                            <span class="ml-2 text-sm text-neutral-500 dark:text-neutral-400 flex-shrink-0">
                                ({{ privateItemCount }})
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<style scoped>
.gl-card {
    animation: fadeIn 0.3s ease-out;
}

@keyframes fadeIn {
    from {
        opacity: 0;
        transform: translateY(8px);
    }
    to {
        opacity: 1;
        transform: translateY(0);
    }
}

.stat-card {
    transition: all 0.2s ease;
}

.stat-card:hover {
    transform: translateY(-2px);
}
</style>

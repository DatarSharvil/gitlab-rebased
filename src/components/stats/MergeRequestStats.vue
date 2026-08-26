<script setup lang="ts">
import { createPinia } from "pinia";
import { computed, onMounted, onUnmounted, ref } from "vue";
import type { z } from "zod";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";
import { calculateReviewTimeStats } from "../../utils/reviewTimeStats";
import CountUp from "../countup/countup.vue";
import MergeRequestList from "../MergeRequestList.vue";
import { useDarkModeStore } from "../stores/darkMode";
import UserTitle from "../UserTitle.vue";

const props = defineProps<{
    instanceUrl: string;
    currentUser: string;
    assignedMergeRequests: z.infer<typeof mergeRequestsSchema>;
    authoredMergeRequests: z.infer<typeof mergeRequestsSchema>;
    reviewedMergeRequests: z.infer<typeof mergeRequestsSchema>;
}>();

type MRType = "assigned" | "reviewed" | "authored";
type MergeRequest = z.infer<typeof mergeRequestsSchema>["publicMergeRequests"][number];
type PrivateMergeRequest = z.infer<typeof mergeRequestsSchema>["privateMergeRequests"][number];

const isPublicMergeRequest = (mr: MergeRequest | PrivateMergeRequest): mr is MergeRequest => "projectName" in mr;

const selectedType = ref<MRType>("authored");
const includePrivate = ref(false);
const timeMetric = ref<"median" | "average">("median");
const filterType = ref<"month" | "milestone">("month");
const selectedFilter = ref<string>("");
const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
const isMRItemOpen = ref<boolean>(false);
const isMobile = ref(window.innerWidth < 640);

const handleMRItemOpen = (open: boolean) => {
    isMRItemOpen.value = open;
};

onMounted(() => {
    darkModeStore.init();

    const handleResize = () => {
        isMobile.value = window.innerWidth < 640;
    };

    window.addEventListener("resize", handleResize);
    handleResize();

    onUnmounted(() => {
        window.removeEventListener("resize", handleResize);
    });
});

const hasPrivateMRs = computed(() => {
    return (
        props.assignedMergeRequests.privateMergeRequests.length > 0 ||
        props.reviewedMergeRequests.privateMergeRequests.length > 0 ||
        props.authoredMergeRequests.privateMergeRequests.length > 0
    );
});

const currentStats = computed(() => {
    const statsMap = {
        assigned: props.assignedMergeRequests as unknown as {
            publicMergeRequests: MergeRequest[];
            privateMergeRequests: PrivateMergeRequest[];
        },
        reviewed: props.reviewedMergeRequests as unknown as {
            publicMergeRequests: MergeRequest[];
            privateMergeRequests: PrivateMergeRequest[];
        },
        authored: props.authoredMergeRequests as unknown as {
            publicMergeRequests: MergeRequest[];
            privateMergeRequests: PrivateMergeRequest[];
        },
    };
    return statsMap[selectedType.value];
});

const mergeRequests = computed(() => {
    const stats = currentStats.value;
    const mrs = includePrivate.value
        ? [...stats.publicMergeRequests, ...stats.privateMergeRequests]
        : stats.publicMergeRequests;

    if (!selectedFilter.value) return mrs;

    return mrs.filter((mr) => {
        if (filterType.value === "milestone") {
            return mr.milestone === selectedFilter.value;
        }
        if (!mr.mergedAt) return false;
        const month = new Date(mr.mergedAt).toLocaleString("default", {
            month: "long",
        });
        return month === selectedFilter.value;
    });
});

const filterOptions = computed(() => {
    const stats = currentStats.value;
    const mrs = [...stats.publicMergeRequests, ...stats.privateMergeRequests];

    if (filterType.value === "milestone") {
        return Array.from(new Set(mrs.map((mr) => mr.milestone).filter((m): m is string => Boolean(m))));
    }

    return Array.from(
        new Set(
            mrs
                .filter((mr) => mr.mergedAt)
                .map((mr) =>
                    new Date(mr.mergedAt as string).toLocaleString("default", {
                        month: "long",
                    }),
                ),
        ),
    ).sort((a, b) => {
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
        return months.indexOf(a) - months.indexOf(b);
    });
});

const reviewTimeStats = computed(() => {
    return calculateReviewTimeStats(mergeRequests.value as MergeRequest[], timeMetric.value);
});

const stats = computed(() => ({
    totalReviews: mergeRequests.value.length,
    reviewTime: reviewTimeStats.value,
    totalAdditions: mergeRequests.value.reduce((acc, mr) => acc + mr.totalLinesAdded, 0),
    totalDeletions: mergeRequests.value.reduce((acc, mr) => acc + mr.totalLinesDeleted, 0),
    totalCommits: mergeRequests.value.reduce(
        (acc, mr) => acc + mr.commitCounts.reduce((sum, count) => sum + count.numberOfCommits, 0),
        0,
    ),
}));

const projectMergeRequests = computed(() => {
    const projectMap = new Map<string, MergeRequest[]>();

    for (const mr of mergeRequests.value) {
        if (!isPublicMergeRequest(mr)) {
            continue;
        }
        const existing = projectMap.get(mr.projectId);
        if (existing) {
            existing.push(mr);
        } else {
            projectMap.set(mr.projectId, [mr]);
        }
    }

    return new Map([...projectMap.entries()].sort(([, a], [, b]) => b.length - a.length));
});

const privateSummary = computed(() => {
    const privateMergeRequests = mergeRequests.value.filter((mr) => !isPublicMergeRequest(mr));

    return {
        count: privateMergeRequests.length,
        projectCount: new Set(privateMergeRequests.map((mr) => mr.projectId)).size,
        linesChanged: privateMergeRequests.reduce((total, mr) => total + mr.totalLinesAdded + mr.totalLinesDeleted, 0),
        commits: privateMergeRequests.reduce(
            (total, mr) => total + mr.commitCounts.reduce((sum, count) => sum + count.numberOfCommits, 0),
            0,
        ),
    };
});

const projectCount = computed(() => new Set(mergeRequests.value.map((mr) => mr.projectId)).size);
</script>

<template>
    <div
        class="gl-card p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-gl-card hover:shadow-gl-card-hover transition-shadow duration-300 flex flex-col"
    >
        <div class="flex flex-col gap-4">
            <UserTitle title="Merge Requests" :instance-url="props.instanceUrl" :current-user="props.currentUser" />
            <div class="flex flex-col sm:flex-row flex-wrap gap-3 items-start sm:items-center">
                <!-- MR Type Tabs -->
                <div class="flex rounded-lg bg-neutral-100 dark:bg-neutral-800 p-1 w-full sm:w-auto overflow-x-auto">
                    <button
                        v-for="type in ['authored', 'assigned', 'reviewed']"
                        :key="type"
                        :class="[
                            'px-4 py-2 text-sm font-medium rounded-md transition-all duration-200 whitespace-nowrap flex-1 sm:flex-auto focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
                            selectedType === type
                                ? 'bg-blue-500 text-white shadow-sm'
                                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-700',
                        ]"
                        @click="selectedType = type as MRType"
                    >
                        {{ type.charAt(0).toUpperCase() + type.slice(1) }}
                    </button>
                </div>

                <!-- Filter Controls -->
                <div class="flex flex-wrap gap-2 w-full sm:w-auto">
                    <select
                        v-model="filterType"
                        class="bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg px-3 py-2 text-sm flex-1 sm:flex-none min-w-[100px] border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200"
                    >
                        <option value="month">Month</option>
                        <option value="milestone">Milestone</option>
                    </select>
                    <select
                        v-model="selectedFilter"
                        class="bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg px-3 py-2 text-sm flex-1 sm:flex-none min-w-[120px] border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200"
                    >
                        <option value="">All</option>
                        <option v-for="option in filterOptions" :key="option" :value="option">
                            {{ option }}
                        </option>
                    </select>
                </div>

                <!-- Privacy Toggle -->
                <div v-if="hasPrivateMRs" class="flex items-center w-full sm:w-auto">
                    <label class="relative inline-flex items-center cursor-pointer">
                        <input v-model="includePrivate" type="checkbox" class="sr-only peer" />
                        <div
                            class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
                        ></div>
                        <span class="ms-3 text-sm font-medium text-neutral-700 dark:text-neutral-300 whitespace-nowrap"
                            >Include Private</span
                        >
                    </label>
                </div>
            </div>
        </div>

        <!-- Stats Grid -->
        <div class="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-4 my-6">
            <div
                class="stat-card p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
            >
                <h3 class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide">
                    Total {{ selectedType.charAt(0).toUpperCase() + selectedType.slice(1) }}
                </h3>
                <p class="mt-2 text-2xl font-bold text-neutral-900 dark:text-white flex justify-center items-center">
                    <CountUp :end-val="stats.totalReviews" :duration="1" />
                </p>
            </div>
            <div
                class="stat-card p-4 bg-white dark:bg-neutral-900/50 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
            >
                <div class="flex justify-center items-center mb-2">
                    <h3 class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide">
                        Review Time
                    </h3>
                </div>
                <p
                    class="text-2xl font-bold text-neutral-900 dark:text-white text-center flex justify-center items-center"
                >
                    <CountUp :end-val="stats.reviewTime" :duration="1" :decimal-places="1" />
                    <span class="ml-1 text-sm font-normal text-neutral-500">hrs</span>
                </p>
                <div class="flex justify-center mt-2 gap-1">
                    <button
                        v-for="metric in ['median', 'average']"
                        :key="metric"
                        :class="[
                            'px-2 py-1 text-xs font-medium rounded-md transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
                            timeMetric === metric
                                ? 'bg-blue-500 text-white'
                                : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-300 dark:hover:bg-neutral-700',
                        ]"
                        @click="timeMetric = metric as 'median' | 'average'"
                    >
                        {{ metric.charAt(0).toUpperCase() + metric.slice(1) }}
                    </button>
                </div>
            </div>
            <div
                class="stat-card p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
            >
                <h3 class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide">
                    Total Commits
                </h3>
                <p class="mt-2 text-2xl font-bold text-neutral-900 dark:text-white flex justify-center items-center">
                    <CountUp :end-val="stats.totalCommits" :duration="1" />
                </p>
            </div>
            <div
                class="stat-card p-4 bg-white dark:bg-neutral-900/50 rounded-lg text-center border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
            >
                <h3 class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide">
                    Projects
                </h3>
                <p class="mt-2 text-2xl font-bold text-neutral-900 dark:text-white flex justify-center items-center">
                    <CountUp :end-val="projectCount" :duration="1" />
                </p>
            </div>
        </div>

        <!-- Code Changes -->
        <div
            class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg mb-6 border border-neutral-200 dark:border-neutral-800"
        >
            <h3 class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide mb-4">
                Code Changes
            </h3>
            <div class="flex items-center gap-6">
                <div class="flex-1">
                    <div class="flex justify-between text-sm mb-2">
                        <span class="font-medium text-green-600 dark:text-green-400">Added</span>
                        <span class="text-green-600 dark:text-green-400 flex items-center font-mono">
                            +<CountUp :end-val="stats.totalAdditions" :duration="2" />
                        </span>
                    </div>
                    <div class="w-full bg-neutral-200 dark:bg-neutral-800 rounded-full h-2">
                        <div
                            class="bg-green-500 h-2 rounded-full transition-all duration-500"
                            :style="`width: ${
                                (stats.totalAdditions / (stats.totalAdditions + stats.totalDeletions)) * 100
                            }%`"
                        ></div>
                    </div>
                </div>
                <div class="flex-1">
                    <div class="flex justify-between text-sm mb-2">
                        <span class="font-medium text-red-600 dark:text-red-400">Deleted</span>
                        <span class="text-red-600 dark:text-red-400 flex items-center font-mono">
                            -<CountUp :end-val="stats.totalDeletions" :duration="2" />
                        </span>
                    </div>
                    <div class="w-full bg-neutral-200 dark:bg-neutral-800 rounded-full h-2">
                        <div
                            class="bg-red-500 h-2 rounded-full transition-all duration-500"
                            :style="`width: ${
                                (stats.totalDeletions / (stats.totalAdditions + stats.totalDeletions)) * 100
                            }%`"
                        ></div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Projects List -->
        <div class="flex-1 overflow-hidden">
            <div class="flex flex-col gap-4">
                <h3 class="text-xs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wide">
                    Projects
                </h3>
            </div>
            <div
                :class="{
                    'overflow-y-auto': true,
                    'rounded-lg': true,
                    'max-h-[15rem]': !isMRItemOpen,
                    'max-h-[25rem]': isMRItemOpen && !isMobile,
                    'max-h-[40rem]': isMRItemOpen && isMobile,
                }"
            >
                <div v-for="[projectId, mrs] in projectMergeRequests" :key="projectId">
                    <MergeRequestList :title="mrs[0].projectName" :merge-requests="mrs" @toggle="handleMRItemOpen" />
                </div>

                <div v-if="privateSummary.count > 0" class="border border-neutral-200 dark:border-neutral-800">
                    <div class="flex items-center justify-between p-2 sm:p-3 bg-white dark:bg-neutral-900/50 rounded">
                        <div class="flex items-center min-w-0">
                            <span class="font-bold dark:text-white truncate text-sm sm:text-base">
                                {{ privateSummary.projectCount }} private
                                {{ privateSummary.projectCount === 1 ? "project" : "projects" }}
                            </span>
                            <span class="ml-2 text-neutral-600 dark:text-neutral-400 flex-shrink-0 text-xs sm:text-sm">
                                ({{ privateSummary.count }} MRs)
                            </span>
                        </div>
                    </div>
                    <div class="p-2 sm:p-3 text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
                        {{ privateSummary.linesChanged.toLocaleString() }} lines changed ·
                        {{ privateSummary.commits.toLocaleString() }} commits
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

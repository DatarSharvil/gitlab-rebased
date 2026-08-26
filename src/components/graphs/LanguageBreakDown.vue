<script setup lang="ts">
import { createPinia } from "pinia";
import { computed, onMounted, onUnmounted, ref } from "vue";
import type { z } from "zod";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";
import { useDarkModeStore } from "../stores/darkMode";
import UserTitle from "../UserTitle.vue";
import { formatNumber, languageMap } from "../utils";

const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
const isMobile = ref(window.innerWidth < 640);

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

const props = defineProps<{
    assignedMRs: z.infer<typeof mergeRequestsSchema>;
    authoredMRs: z.infer<typeof mergeRequestsSchema>;
    reviewedMRs: z.infer<typeof mergeRequestsSchema>;
    currentUser: string;
    instanceUrl: string;
}>();

const selectedType = ref<"authored" | "reviewed" | "assigned">("authored");
const includePrivate = ref(false);
const selectedProject = ref<string>("all");
const showDetails = ref(true);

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
</script>

<template>
    <div
        class="p-4 sm:p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-gl-card"
    >
        <div class="space-y-3 sm:space-y-4">
            <UserTitle title="Top Languages" :current-user="currentUser" :instance-url="instanceUrl" />
            <div class="flex flex-col sm:flex-row gap-2 sm:gap-4 sm:items-center">
                <select
                    v-model="selectedType"
                    class="w-full sm:w-auto bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-md px-3 py-2 text-sm"
                >
                    <option value="authored">Authored MRs</option>
                    <option value="reviewed">Reviewed MRs</option>
                    <option value="assigned">Assigned MRs</option>
                </select>
                <select
                    v-model="selectedProject"
                    class="w-full sm:w-auto bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-md px-3 py-2 text-sm"
                >
                    <option value="all">All Projects</option>
                    <option v-for="project in projectOptions" :key="project" :value="project">
                        {{ project }}
                    </option>
                </select>
            </div>
            <div
                v-show="showDetails"
                class="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 sm:gap-3"
            >
                <div
                    v-for="stat in fileTypeStats"
                    :key="stat.extension"
                    class="p-2 sm:p-3 bg-white dark:bg-neutral-900/50 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-md transition-all duration-200"
                >
                    <div class="flex items-center gap-2">
                        <div class="w-2.5 h-2.5 rounded-full" :style="{ backgroundColor: stat.color }"></div>
                        <h4 class="font-medium text-xs sm:text-sm text-neutral-900 dark:text-white">
                            {{ stat.language }}
                        </h4>
                    </div>
                    <div class="mt-1 sm:mt-1.5 space-y-0.5 text-xs sm:text-xs">
                        <div class="flex justify-between">
                            <span class="text-neutral-600 dark:text-neutral-400">Files:</span>
                            <span class="font-medium text-neutral-900 dark:text-white">{{ stat.count }}</span>
                        </div>
                        <div class="flex justify-between">
                            <span class="text-neutral-600 dark:text-neutral-400">Changes:</span>
                            <span class="font-medium text-neutral-900 dark:text-white">
                                {{ formatNumber(stat.additions + stat.deletions) }}
                            </span>
                        </div>
                        <div class="flex justify-between">
                            <span class="text-neutral-600 dark:text-neutral-400">Ratio:</span>
                            <span class="font-medium text-neutral-900 dark:text-white">
                                {{ ((stat.additions / (stat.additions + stat.deletions || 1)) * 100).toFixed(1) }}%
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

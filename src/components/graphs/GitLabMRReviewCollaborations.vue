<script setup lang="ts">
import { createPinia } from "pinia";
import { computed, onMounted, ref } from "vue";
import VueApexCharts from "vue3-apexcharts";
import type { z } from "zod";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";
import MergeRequestList from "../MergeRequestList.vue";
import { useDarkModeStore } from "../stores/darkMode";
import UserTitle from "../UserTitle.vue";

const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
onMounted(() => {
    darkModeStore.init();
});

interface Props {
    currentUser: string;
    instanceUrl: string;
    reviewedMergeRequests: z.infer<typeof mergeRequestsSchema>;
}

const props = defineProps<Props>();

type PublicMergeRequest = z.infer<typeof mergeRequestsSchema>["publicMergeRequests"][number];
const includePrivate = ref(false);
const showDataLabels = ref(false);
const includeGitLabBot = ref(false);

const isGitLabBot = (username: string) => {
    return username === "gitlab-bot";
};

const isUnknownUser = (username: string) => {
    return username === "unknown";
};

const mergeRequests = computed(() => {
    return includePrivate.value
        ? [...props.reviewedMergeRequests.publicMergeRequests, ...props.reviewedMergeRequests.privateMergeRequests]
        : props.reviewedMergeRequests.publicMergeRequests;
});

const projectCollaborationStats = computed(() => {
    const projectStats = new Map<
        string,
        {
            projectName: string;
            projectFullPath: string;
            mergeRequests: Array<{
                mr: PublicMergeRequest;
                collaborators: Array<{
                    username: string;
                    commitCount: number;
                }>;
            }>;
        }
    >();

    for (const mr of mergeRequests.value) {
        if (!("authorUsername" in mr)) continue;
        const publicMr = mr as PublicMergeRequest;

        if (!includeGitLabBot.value && isGitLabBot(publicMr.authorUsername)) continue;
        if (isUnknownUser(publicMr.authorUsername)) continue;

        const mrCollaborators = new Map<string, number>();

        if (publicMr.authorUsername !== props.currentUser) {
            mrCollaborators.set(
                publicMr.authorUsername,
                publicMr.commitCounts.reduce(
                    (sum, count) => sum + (count.author === publicMr.authorUsername ? count.numberOfCommits : 0),
                    0,
                ),
            );
        }

        for (const commit of publicMr.commitCounts) {
            if (!includeGitLabBot.value && isGitLabBot(commit.author)) continue;
            if (isUnknownUser(commit.author)) continue;
            if (commit.author !== props.currentUser) {
                mrCollaborators.set(commit.author, (mrCollaborators.get(commit.author) || 0) + commit.numberOfCommits);
            }
        }

        if (!projectStats.has(publicMr.projectId)) {
            projectStats.set(publicMr.projectId, {
                projectName: publicMr.projectName,
                projectFullPath: publicMr.projectFullPath,
                mergeRequests: [],
            });
        }

        const project = projectStats.get(publicMr.projectId);
        if (project) {
            project.mergeRequests.push({
                mr: publicMr,
                collaborators: Array.from(mrCollaborators.entries()).map(([username, commitCount]) => ({
                    username,
                    commitCount,
                })),
            });
        }
    }

    return Array.from(projectStats.values())
        .map((project) => ({
            ...project,
            mergeRequests: project.mergeRequests.sort((a, b) => b.collaborators.length - a.collaborators.length),
        }))
        .sort((a, b) => b.mergeRequests.length - a.mergeRequests.length)
        .slice(0, 10);
});

const chartSeries = computed(() => {
    const maxCollaborators = Math.max(
        ...projectCollaborationStats.value.flatMap((p) => p.mergeRequests.map((mr) => mr.collaborators.length)),
    );

    return Array.from({ length: maxCollaborators }, (_, i) => ({
        name: `${i + 1} ${i === 0 ? "collaborator" : "collaborators"}`,
        data: projectCollaborationStats.value.map((project) => {
            return project.mergeRequests.filter((mr) => mr.collaborators.length === i + 1).length;
        }),
    }));
});

const chartOptions = computed(() => ({
    chart: {
        type: "bar" as const,
        height: 350,
        stacked: true,
        toolbar: {
            show: false,
        },
        background: "transparent",
        foreColor: darkModeStore.isDark ? "#94a3b8" : "#475569",
        events: {
            dataPointSelection: (
                _event: unknown,
                _chartContext: unknown,
                config: { seriesIndex: number; dataPointIndex: number },
            ) => {
                const projectName = projectCollaborationStats.value[config.dataPointIndex].projectFullPath;
                selectedProject.value = selectedProject.value === projectName ? null : projectName;
            },
        },
    },
    plotOptions: {
        bar: {
            horizontal: false,
            borderRadius: 4,
            columnWidth: "70%",
        },
    },
    dataLabels: {
        enabled: showDataLabels.value,
        formatter: (val: number) => Math.round(val),
    },
    xaxis: {
        categories: projectCollaborationStats.value.map((p) => p.projectName),
        labels: {
            style: {
                colors: darkModeStore.isDark ? "#94a3b8" : "#475569",
            },
            rotate: -45,
            trim: true,
            maxHeight: 100,
        },
        title: {
            text: "Projects",
            style: {
                color: darkModeStore.isDark ? "#94a3b8" : "#475569",
            },
        },
    },
    yaxis: {
        labels: {
            style: {
                colors: darkModeStore.isDark ? "#94a3b8" : "#475569",
            },
            formatter: (val: number) => String(Math.round(val)),
        },
        title: {
            text: "Number of Merge Requests",
            style: {
                color: darkModeStore.isDark ? "#94a3b8" : "#475569",
            },
        },
    },
    title: {
        text: "Number of Collaborators per Reviewed MR by Project",
        align: "center" as const,
        style: {
            fontSize: "18px",
            color: darkModeStore.isDark ? "#94a3b8" : "#475569",
        },
    },
    tooltip: {
        theme: darkModeStore.isDark ? "dark" : "light",
        y: {
            formatter: (val: number) => `${Math.round(val)} MRs`,
        },
    },
    fill: {
        opacity: 1,
    },
    legend: {
        position: "bottom" as const,
        horizontalAlign: "center" as const,
        labels: {
            colors: darkModeStore.isDark ? "#94a3b8" : "#475569",
        },
    },
    colors: [
        "#22c55e",
        "#eab308",
        "#ec4899",
        "#8b5cf6",
        "#f97316",
        "#06b6d4",
        "#ef4444",
        "#14b8a6",
        "#d946ef",
        "#f43f5e",
    ],
}));

const totalStats = computed(() => {
    const stats = {
        totalMRs: 0,
        totalCollaborators: new Set<string>(),
        avgCollaboratorsPerMR: 0,
    };

    let totalCollaboratorCount = 0;
    for (const project of projectCollaborationStats.value) {
        stats.totalMRs += project.mergeRequests.length;
        for (const mr of project.mergeRequests) {
            totalCollaboratorCount += mr.collaborators.length;
            for (const c of mr.collaborators) {
                stats.totalCollaborators.add(c.username);
            }
        }
    }

    stats.avgCollaboratorsPerMR = totalCollaboratorCount / stats.totalMRs;

    return stats;
});

const descriptionText = computed(() => {
    const { totalMRs, totalCollaborators, avgCollaboratorsPerMR } = totalStats.value;
    return `You've reviewed ${totalMRs} merge requests that involved collaboration between multiple developers. 
    These MRs included work from ${totalCollaborators.size} unique contributors, 
    with an average of ${avgCollaboratorsPerMR.toFixed(1)} people working on each MR.
    The chart below shows how many people collaborated on each MR, grouped by project.`;
});

const selectedProject = ref<string | null>(null);

const selectedProjectData = computed(() => {
    if (!selectedProject.value) return null;
    return projectCollaborationStats.value.find((p) => p.projectFullPath === selectedProject.value);
});

const groupedMergeRequests = computed(() => {
    if (!selectedProjectData.value) return [];

    const grouped = new Map<
        number,
        { collaboratorCount: number; mergeRequests: typeof selectedProjectData.value.mergeRequests }
    >();

    for (const mrData of selectedProjectData.value.mergeRequests) {
        const count = mrData.collaborators.length;
        if (!grouped.has(count)) {
            grouped.set(count, { collaboratorCount: count, mergeRequests: [] });
        }
        grouped.get(count)?.mergeRequests.push(mrData);
    }

    return Array.from(grouped.values()).sort((a, b) => b.collaboratorCount - a.collaboratorCount);
});
</script>

<template>
    <div
        class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-gl-card"
    >
        <div class="flex flex-col gap-4 mb-6">
            <UserTitle :current-user="currentUser" title="Review Collaborations" :instance-url="instanceUrl" />

            <div class="flex flex-wrap gap-4 items-center">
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
                <div class="flex items-center">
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

                <!-- GitLab Bot Toggle -->
                <div class="flex items-center">
                    <label class="relative inline-flex items-center cursor-pointer">
                        <input v-model="includeGitLabBot" type="checkbox" class="sr-only peer" />
                        <div
                            class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
                        ></div>
                        <span class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300 whitespace-nowrap"
                            >Include GitLab Bot</span
                        >
                    </label>
                </div>
            </div>
        </div>

        <div class="bg-white dark:bg-neutral-900/50 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800">
            <p class="text-neutral-700 dark:text-neutral-300 mb-4">
                {{ descriptionText }}
            </p>

            <div class="min-h-[200px]">
                <VueApexCharts type="bar" height="400" :options="chartOptions" :series="chartSeries" />
            </div>
        </div>

        <!-- Selected Project Details -->
        <div v-if="selectedProjectData" class="mt-6 border-t border-neutral-200 dark:border-neutral-800 pt-6">
            <div class="flex justify-between items-center mb-4">
                <h3 class="text-lg font-semibold text-neutral-900 dark:text-white">
                    {{ selectedProjectData.projectName }}
                </h3>
                <button
                    class="p-1 text-neutral-400 hover:text-neutral-600 dark:text-neutral-500 dark:hover:text-neutral-300 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                    @click="selectedProject = null"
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

            <div class="space-y-2">
                <div v-for="group in groupedMergeRequests" :key="group.collaboratorCount">
                    <MergeRequestList
                        :title="`${group.collaboratorCount} collaborator${group.collaboratorCount === 1 ? '' : 's'} (${group.mergeRequests.length} MR${group.mergeRequests.length === 1 ? '' : 's'})`"
                        :merge-requests="group.mergeRequests.map((mr) => mr.mr)"
                    />
                </div>
            </div>
        </div>
    </div>
</template>

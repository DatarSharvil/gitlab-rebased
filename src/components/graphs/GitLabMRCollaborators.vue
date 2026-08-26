<script setup lang="ts">
import { createPinia } from "pinia";
import { computed, onMounted, onUnmounted, ref } from "vue";
import VueApexCharts from "vue3-apexcharts";
import type { z } from "zod";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";
import type { userDetailsOutputSchema } from "../../node/user_info/user_details_etl";
import { formatAvatarUrl } from "../../shared/handleAvatarUrl";
import MergeRequestList from "../MergeRequestList.vue";
import { useDarkModeStore } from "../stores/darkMode";
import UserProfileTooltip from "../UserProfileTooltip.vue";
import UserTitle from "../UserTitle.vue";

const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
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

interface Props {
    currentUser: string;
    instanceUrl: string;
    assignedMergeRequests: z.infer<typeof mergeRequestsSchema>;
    authoredMergeRequests: z.infer<typeof mergeRequestsSchema>;
    reviewedMergeRequests: z.infer<typeof mergeRequestsSchema>;
    userDetails: z.infer<typeof userDetailsOutputSchema>;
}

const props = defineProps<Props>();

type MRType = "assigned" | "reviewed" | "authored";
type PublicMergeRequest = z.infer<typeof mergeRequestsSchema>["publicMergeRequests"][number];

const selectedType = ref<MRType>("authored");
const showDataLabels = ref(false);
const includePrivate = ref(false);
const includeGitLabBot = ref(false);
const isMobile = ref(window.innerWidth < 640);

const isGitLabBot = (username: string) => {
    return username === "gitlab-bot";
};

const isUnknownUser = (username: string) => {
    return username === "unknown";
};

// Add tooltip state
const tooltipState = ref({
    show: false,
    x: 0,
    y: 0,
    username: "",
    userData: null as {
        bio: string | null;
        jobTitle: string | null;
        organization: string | null;
        createdAt: string;
        groupCount: number | null;
        avatarUrl: string | null;
        starredProjects: Array<{
            name: string;
            fullPath: string;
        }>;
    } | null,
});

// Handle tooltip visibility
const showTooltip = (event: MouseEvent, username: string) => {
    tooltipState.value = {
        show: true,
        x: event.clientX,
        y: event.clientY,
        username,
        userData: null, // You'll need to fetch this data
    };
};

const hideTooltip = () => {
    tooltipState.value.show = false;
};

const currentStats = computed(() => {
    const statsMap = {
        assigned: props.assignedMergeRequests,
        reviewed: props.reviewedMergeRequests,
        authored: props.authoredMergeRequests,
    };
    return statsMap[selectedType.value];
});

const mergeRequests = computed(() => {
    const stats = currentStats.value;
    return includePrivate.value
        ? [...stats.publicMergeRequests, ...stats.privateMergeRequests]
        : stats.publicMergeRequests;
});

// Update the description text based on the selected type
const descriptionText = computed(() => {
    switch (selectedType.value) {
        case "authored":
            return `${totalCollaborators.value} people have contributed commits to merge requests you authored. 
      This shows everyone who committed directly to your MRs, helping you identify your closest code collaborators.`;
        case "reviewed":
            return `${totalCollaborators.value} people have authored or contributed to merge requests you reviewed. 
      This shows the developers whose code you've helped improve through code review.`;
        case "assigned":
            return `${totalCollaborators.value} people have contributed to merge requests assigned to you. 
      This shows everyone who committed to MRs you were responsible for.`;
        default:
            return "";
    }
});

const chartTitle = computed(() => {
    switch (selectedType.value) {
        case "authored":
            return "Top Contributors to Your MRs";
        case "reviewed":
            return "Top Developers You've Reviewed";
        case "assigned":
            return "Top Contributors to Assigned MRs";
        default:
            return "";
    }
});

// Get collaborator statistics with improved review logic
const collaboratorStats = computed(() => {
    const collaboratorMap = new Map<
        string,
        {
            username: string;
            commitCount: number;
            mergeRequests: PublicMergeRequest[];
        }
    >();

    for (const mr of mergeRequests.value) {
        if (!("authorUsername" in mr)) continue;
        const publicMr = mr as PublicMergeRequest;

        if (!includeGitLabBot.value && isGitLabBot(publicMr.authorUsername)) continue;
        if (isUnknownUser(publicMr.authorUsername)) continue;

        // For reviewed MRs, count the author as a collaborator
        if (selectedType.value === "reviewed") {
            const author = publicMr.authorUsername;
            if (author !== props.currentUser) {
                if (!collaboratorMap.has(author)) {
                    collaboratorMap.set(author, {
                        username: author,
                        commitCount: 0,
                        mergeRequests: [],
                    });
                }
                const collaborator = collaboratorMap.get(author);
                if (collaborator) {
                    // Count all commits in the MR for the author
                    collaborator.commitCount += publicMr.commitCounts.reduce(
                        (sum, count) => sum + (count.author === author ? count.numberOfCommits : 0),
                        0,
                    );
                    if (!collaborator.mergeRequests.includes(publicMr)) {
                        collaborator.mergeRequests.push(publicMr);
                    }
                }
            }
        }

        // For authored/assigned MRs, count other committers
        if (selectedType.value !== "reviewed") {
            for (const commit of publicMr.commitCounts) {
                if (!includeGitLabBot.value && isGitLabBot(commit.author)) continue;
                if (isUnknownUser(commit.author)) continue;

                if (commit.author !== publicMr.authorUsername && commit.author !== props.currentUser) {
                    if (!collaboratorMap.has(commit.author)) {
                        collaboratorMap.set(commit.author, {
                            username: commit.author,
                            commitCount: 0,
                            mergeRequests: [],
                        });
                    }
                    const collaborator = collaboratorMap.get(commit.author);
                    if (collaborator) {
                        collaborator.commitCount += commit.numberOfCommits;
                        if (!collaborator.mergeRequests.includes(publicMr)) {
                            collaborator.mergeRequests.push(publicMr);
                        }
                    }
                }
            }
        }
    }

    return Array.from(collaboratorMap.values())
        .sort((a, b) => b.commitCount - a.commitCount)
        .slice(0, 10);
});

// Total number of unique collaborators
const totalCollaborators = computed(() => {
    const uniqueCollaborators = new Set<string>();

    for (const mr of mergeRequests.value) {
        if (!("authorUsername" in mr)) continue;
        const publicMr = mr as PublicMergeRequest;
        if (!includeGitLabBot.value && isGitLabBot(publicMr.authorUsername)) continue;
        if (isUnknownUser(publicMr.authorUsername)) continue;

        for (const commit of publicMr.commitCounts) {
            if (!includeGitLabBot.value && isGitLabBot(commit.author)) continue;
            if (isUnknownUser(commit.author)) continue;
            if (commit.author !== publicMr.authorUsername && commit.author !== props.currentUser) {
                uniqueCollaborators.add(commit.author);
            }
        }
    }

    return uniqueCollaborators.size;
});

// Bar chart options
const barChartOptions = computed(() => ({
    chart: {
        type: "bar" as const,
        height: isMobile.value ? 250 : 350,
        toolbar: {
            show: false,
        },
        background: "transparent",
        foreColor: darkModeStore.isDark ? "#94a3b8" : "#475569",
    },
    plotOptions: {
        bar: {
            horizontal: isMobile.value,
            borderRadius: 4,
            dataLabels: {
                position: isMobile.value ? "center" : "top",
            },
        },
    },
    dataLabels: {
        enabled: showDataLabels.value,
        formatter: (val: number) => `${val} commits`,
        style: {
            colors: [darkModeStore.isDark ? "#94a3b8" : "#475569"],
            fontSize: isMobile.value ? "10px" : "12px",
        },
    },
    xaxis: {
        categories: collaboratorStats.value.map((c) => c.username),
        title: {
            text: isMobile.value ? "" : "Number of Commits",
        },
        labels: {
            style: {
                fontSize: isMobile.value ? "10px" : "12px",
            },
        },
    },
    yaxis: {
        title: {
            text: isMobile.value ? "" : "Collaborator",
        },
        labels: {
            style: {
                fontSize: isMobile.value ? "10px" : "12px",
            },
        },
    },
    colors: ["#3b82f6"],
    title: {
        text: "Top Collaborators by Commits",
        align: "center" as const,
        style: {
            fontSize: "18px",
            color: darkModeStore.isDark ? "#94a3b8" : "#475569",
        },
    },
    tooltip: {
        theme: darkModeStore.isDark ? "dark" : "light",
        y: {
            formatter: (val: number) => `${val} commits`,
        },
    },
}));

// Bar chart series data
const barChartSeries = computed(() => [
    {
        name: "Commits",
        data: collaboratorStats.value.map((c) => c.commitCount),
    },
]);

const truncate = (text: string, maxLength: number) => {
    return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
};

// Create a map of usernames to their details
const userDetailsMap = computed(() => {
    const map = new Map();
    for (const user of props.userDetails.users) {
        map.set(user.username, user);
    }
    return map;
});
</script>

<template>
    <div
        class="p-4 sm:p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-gl-card"
    >
        <div class="flex flex-col gap-4 mb-6">
            <UserTitle :current-user="currentUser" title="MR Collaborators" :instance-url="instanceUrl" />

            <div class="flex flex-col sm:flex-row flex-wrap gap-4 items-start sm:items-center">
                <!-- Data Labels Toggle -->
                <div class="flex items-center w-full sm:w-auto">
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
                <div class="flex items-center w-full sm:w-auto">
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
                <div class="flex items-center w-full sm:w-auto">
                    <label class="relative inline-flex items-center cursor-pointer">
                        <input v-model="includeGitLabBot" type="checkbox" class="sr-only peer" />
                        <div
                            class="w-11 h-6 bg-neutral-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-500/25 rounded-full peer dark:bg-neutral-800 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-800 peer-checked:bg-blue-500"
                        ></div>
                    </label>
                    <span class="ms-3 text-sm font-medium text-neutral-900 dark:text-neutral-300 whitespace-nowrap"
                        >Include GitLab Bot</span
                    >
                </div>
            </div>
            <!-- MR Type Tabs -->
            <div class="flex rounded-lg bg-neutral-100 dark:bg-neutral-800 p-1 w-full sm:w-auto overflow-x-auto">
                <button
                    v-for="type in ['authored', 'reviewed', 'assigned']"
                    :key="type"
                    :class="[
                        'px-4 py-2 text-sm font-medium rounded-md transition-all duration-200 whitespace-nowrap flex-1 sm:flex-auto focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
                        selectedType === type
                            ? 'bg-blue-500 text-white'
                            : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700',
                    ]"
                    @click="selectedType = type as MRType"
                >
                    <span v-if="type === 'authored'">Your MRs</span>
                    <span v-else-if="type === 'reviewed'">Reviewed MRs</span>
                    <span v-else>Assigned MRs</span>
                </button>
            </div>
        </div>

        <div
            class="bg-white dark:bg-neutral-900/50 p-3 sm:p-4 rounded-xl border border-neutral-200 dark:border-neutral-800"
        >
            <p class="text-sm sm:text-base text-neutral-700 dark:text-neutral-300 mb-4">
                {{ descriptionText }}
            </p>

            <div class="min-h-[100px] -mx-3 sm:mx-0">
                <VueApexCharts
                    type="bar"
                    :height="isMobile ? '250' : '400'"
                    :options="{ ...barChartOptions, title: { ...barChartOptions.title, text: chartTitle } }"
                    :series="barChartSeries"
                />
            </div>

            <!-- Top Collaborators Avatars -->
            <div class="mt-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                <div
                    v-for="collaborator in collaboratorStats"
                    :key="collaborator.username"
                    class="flex items-center gap-2 bg-neutral-100 dark:bg-neutral-800 p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-blue-500 transition-colors"
                    @mouseenter="showTooltip($event, collaborator.username)"
                    @mouseleave="hideTooltip"
                >
                    <img
                        :src="formatAvatarUrl(userDetailsMap.get(collaborator.username)?.avatarUrl) ?? ''"
                        :alt="collaborator.username"
                        width="24"
                        height="24"
                        loading="lazy"
                        decoding="async"
                        class="w-6 h-6 rounded-full ring-1 ring-neutral-300 dark:ring-neutral-600"
                    />
                    <div class="min-w-0 flex-1">
                        <p class="text-xs font-medium text-neutral-900 dark:text-neutral-200 truncate">
                            {{ truncate(collaborator.username, isMobile ? 15 : 20) }}
                        </p>
                        <p class="text-[10px] text-neutral-600 dark:text-neutral-400">
                            {{ collaborator.commitCount }} commits in {{ collaborator.mergeRequests.length }} MRs
                        </p>
                        <p class="text-[10px] text-neutral-600 dark:text-neutral-400 truncate">
                            {{
                                truncate(
                                    userDetailsMap.get(collaborator.username)?.organization || "Independent",
                                    isMobile ? 15 : 20,
                                )
                            }}
                        </p>
                    </div>
                </div>
            </div>
        </div>

        <!-- Detailed List Section -->
        <div class="mt-6 sm:mt-8 space-y-4">
            <div v-for="collaborator in collaboratorStats" :key="collaborator.username">
                <MergeRequestList
                    :title="
                        selectedType === 'reviewed'
                            ? `MRs authored by ${collaborator.username}`
                            : `MRs with contributions from ${collaborator.username}`
                    "
                    :merge-requests="collaborator.mergeRequests"
                />
            </div>
        </div>

        <!-- User Profile Tooltip -->
        <UserProfileTooltip
            v-if="tooltipState.userData"
            :show="tooltipState.show"
            :x="tooltipState.x"
            :y="tooltipState.y"
            :username="tooltipState.username"
            v-bind="tooltipState.userData"
        />
    </div>
</template>

<script setup lang="ts">
import type { ApexOptions } from "apexcharts";
import { createPinia } from "pinia";
import { computed, onMounted, type Ref, ref } from "vue";
import VueApexCharts from "vue3-apexcharts";
import type { z } from "zod";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";
import type { userDetailsOutputSchema } from "../../node/user_info/user_details_etl";
import { formatAvatarUrl } from "../../shared/handleAvatarUrl";
import { useDarkModeStore } from "../stores/darkMode";
import UserProfileTooltip from "../UserProfileTooltip.vue";

const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
onMounted(() => {
    darkModeStore.init();
});

interface Props {
    currentUser: string;
    authoredMergeRequests: z.infer<typeof mergeRequestsSchema>;
    reviewedMergeRequests: z.infer<typeof mergeRequestsSchema>;
    userDetails: z.infer<typeof userDetailsOutputSchema>;
}

const props = defineProps<Props>();

interface Reviewer {
    username: string;
    reviewsGiven: number;
    reviewsReceived: number;
    projectCount: number;
    isMutual: boolean;
    avatarUrl: string | null;
    organization: string | null;
}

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

const showTooltip = (event: MouseEvent, username: string) => {
    const target = event.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    const userData = props.userDetails.users.find((u) => u.username === username);
    tooltipState.value = {
        show: true,
        x: rect.left + window.scrollX,
        y: rect.top + window.scrollY,
        username,
        userData: userData ?? null,
    };
};

const hideTooltip = () => {
    tooltipState.value.show = false;
};

const userDetailsMap = computed(() => {
    const map = new Map<string, { avatarUrl: string | undefined; organization: string | undefined }>();
    for (const user of props.userDetails.users) {
        map.set(user.username, {
            avatarUrl: user.avatarUrl === null ? undefined : user.avatarUrl,
            organization: user.organization === null ? undefined : user.organization,
        });
    }
    return map;
});

const mutualReviewers: Ref<Reviewer[]> = computed(() => {
    const mutualRelations = new Map<
        string,
        {
            reviewsGiven: number;
            reviewsReceived: number;
            projects: Set<string>;
        }
    >();

    for (const mr of props.authoredMergeRequests.publicMergeRequests) {
        for (const reviewer of mr.reviewerUsernames) {
            if (!mutualRelations.has(reviewer)) {
                mutualRelations.set(reviewer, {
                    reviewsGiven: 0,
                    reviewsReceived: 0,
                    projects: new Set(),
                });
            }
            const relation = mutualRelations.get(reviewer);
            if (relation) {
                relation.reviewsGiven++;
                relation.projects.add(mr.projectFullPath);
            }
        }
    }

    for (const mr of props.reviewedMergeRequests.publicMergeRequests) {
        const author = mr.authorUsername;
        if (!mutualRelations.has(author)) {
            mutualRelations.set(author, {
                reviewsGiven: 0,
                reviewsReceived: 0,
                projects: new Set(),
            });
        }
        const relation = mutualRelations.get(author);
        if (relation) {
            relation.reviewsReceived++;
            relation.projects.add(mr.projectFullPath);
        }
    }

    return Array.from(mutualRelations.entries())
        .map(([username, stats]) => {
            const userDetails = userDetailsMap.value.get(username);
            return {
                username,
                reviewsGiven: stats.reviewsGiven,
                reviewsReceived: stats.reviewsReceived,
                projectCount: stats.projects.size,
                isMutual: stats.reviewsGiven > 0 && stats.reviewsReceived > 0,
                avatarUrl: userDetails?.avatarUrl || null,
                organization: userDetails?.organization || null,
            };
        })
        .filter((stats) => stats.reviewsGiven > 0 || stats.reviewsReceived > 0)
        .sort((a, b) => b.reviewsGiven + b.reviewsReceived - (a.reviewsGiven + a.reviewsReceived));
});

const mutualReviewsChartOptions = computed(() => {
    const maxGiven = Math.max(...mutualReviewers.value.map((r) => r.reviewsGiven));
    const maxReceived = Math.max(...mutualReviewers.value.map((r) => r.reviewsReceived));

    return {
        chart: {
            type: "scatter",
            height: 350,
            toolbar: { show: false },
            background: "transparent",
            foreColor: darkModeStore.isDark ? "#94a3b8" : "#475569",
            fontFamily: "inherit",
        },
        grid: {
            borderColor: darkModeStore.isDark ? "#334155" : "#e2e8f0",
            strokeDashArray: 4,
            xaxis: {
                lines: {
                    show: true,
                },
            },
            yaxis: {
                lines: {
                    show: true,
                },
            },
        },
        xaxis: {
            title: {
                text: "Reviews Given",
                style: {
                    fontSize: "14px",
                    fontWeight: 500,
                },
            },
            tickAmount: 5,
            min: 0,
            max: Math.min(maxGiven + 2, Math.ceil(maxGiven * 1.1)),
            labels: {
                style: {
                    colors: darkModeStore.isDark ? "#94a3b8" : "#475569",
                },
            },
            axisBorder: {
                show: false,
            },
            axisTicks: {
                show: false,
            },
        },
        yaxis: {
            title: {
                text: "Reviews Received",
                style: {
                    fontSize: "14px",
                    fontWeight: 500,
                },
            },
            tickAmount: 5,
            min: 0,
            max: Math.min(maxReceived + 2, Math.ceil(maxReceived * 1.1)),
            labels: {
                style: {
                    colors: darkModeStore.isDark ? "#94a3b8" : "#475569",
                },
            },
        },
        tooltip: {
            theme: darkModeStore.isDark ? "dark" : "light",
            custom: ({ dataPointIndex }: { dataPointIndex: number }) => {
                const data = mutualReviewers.value[dataPointIndex];
                const bgClass = darkModeStore.isDark ? "bg-neutral-800" : "bg-white";
                const textClass = darkModeStore.isDark ? "text-neutral-200" : "text-neutral-800";
                return `
          <div class="p-2 ${bgClass} ${textClass}">
            <div class="font-bold">${data.username}</div>
            <div>Reviews Given: ${data.reviewsGiven}</div>
            <div>Reviews Received: ${data.reviewsReceived}</div>
            <div>Projects: ${data.projectCount}</div>
          </div>
        `;
            },
        },
        markers: {
            size: [8, 24],
            colors: ["#3b82f6"],
            strokeColors: darkModeStore.isDark ? "#1e293b" : "#ffffff",
            strokeWidth: 2,
        },
    } satisfies ApexOptions;
});

const mutualReviewsChartSeries = computed(() => {
    const maxProjects = Math.max(...mutualReviewers.value.map((r) => r.projectCount));
    return [
        {
            name: "Reviews",
            data: mutualReviewers.value.map((reviewer) => ({
                x: reviewer.reviewsGiven,
                y: reviewer.reviewsReceived,
                size: 8 + (reviewer.projectCount / maxProjects) * 16,
            })),
        },
    ];
});

const getAvatarUrl = (url: string | undefined | null) => formatAvatarUrl(url || "");

const truncate = (text: string, maxLength: number) => {
    return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
};
</script>

<template>
    <div
        class="p-8 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-gl-card"
    >
        <h2 class="text-2xl font-bold text-neutral-900 dark:text-white mb-4">GitLab Review Network</h2>

        <div class="space-y-6">
            <div
                class="bg-white dark:bg-neutral-900/50 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800"
            >
                <VueApexCharts
                    type="scatter"
                    height="400"
                    :options="mutualReviewsChartOptions"
                    :series="mutualReviewsChartSeries"
                />
                <!-- Top Reviewers Avatars -->
                <div class="mt-4 flex flex-wrap gap-2">
                    <div
                        v-for="reviewer in mutualReviewers.slice(0, 8)"
                        :key="reviewer.username"
                        class="flex items-center gap-2 bg-neutral-100 dark:bg-neutral-800 p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-blue-500 transition-colors"
                        @mouseenter="showTooltip($event, reviewer.username)"
                        @mouseleave="hideTooltip"
                    >
                        <img
                            :src="getAvatarUrl(reviewer.avatarUrl) ?? ''"
                            :alt="reviewer.username"
                            width="24"
                            height="24"
                            loading="lazy"
                            decoding="async"
                            class="w-6 h-6 rounded-full ring-1 ring-neutral-300 dark:ring-neutral-600"
                        />
                        <div class="min-w-0">
                            <p class="text-xs font-medium text-neutral-900 dark:text-neutral-200 truncate">
                                {{ truncate(reviewer.username, 20) }}
                            </p>
                            <p class="text-[10px] text-neutral-600 dark:text-neutral-400 truncate">
                                {{ truncate(reviewer.organization || "Independent", 20) }}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            <!-- New collapsible list section -->
            <div class="space-y-4">
                <details class="group">
                    <summary
                        class="flex items-center p-2 bg-white dark:bg-neutral-900/50 rounded cursor-pointer hover:bg-neutral-200/80 dark:hover:bg-neutral-800/70 transition-colors"
                    >
                        <span class="font-bold dark:text-white truncate">Review Network Details</span>
                        <span class="ml-2 text-neutral-600 dark:text-neutral-400 flex-shrink-0">
                            ({{ mutualReviewers.length }} people)
                        </span>
                    </summary>
                    <div class="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div
                            v-for="reviewer in mutualReviewers"
                            :key="reviewer.username"
                            class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg hover:bg-neutral-200/80 dark:hover:bg-neutral-800/70 transition-colors"
                            @mouseenter="showTooltip($event, reviewer.username)"
                            @mouseleave="hideTooltip"
                        >
                            <div class="flex items-center gap-3">
                                <img
                                    :src="getAvatarUrl(reviewer.avatarUrl) ?? ''"
                                    :alt="reviewer.username"
                                    width="40"
                                    height="40"
                                    loading="lazy"
                                    decoding="async"
                                    class="w-10 h-10 rounded-full ring-1 ring-neutral-300 dark:ring-neutral-600"
                                />
                                <div class="flex-1 min-w-0">
                                    <div class="flex items-center gap-2">
                                        <a
                                            :href="`https://gitlab.com/${reviewer.username}`"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            class="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 hover:underline font-medium"
                                        >
                                            @{{ reviewer.username }}
                                        </a>
                                        <span class="text-neutral-600 dark:text-neutral-400">•</span>
                                        <span class="text-neutral-600 dark:text-neutral-400">{{
                                            reviewer.organization || "Independent"
                                        }}</span>
                                    </div>
                                    <div class="mt-2 flex items-center gap-2">
                                        <span
                                            class="px-2 py-1 text-sm bg-blue-100 text-blue-800 dark:bg-blue-800 dark:text-blue-100 rounded-full"
                                        >
                                            {{ reviewer.reviewsGiven }} reviews given
                                        </span>
                                        <span
                                            class="px-2 py-1 text-sm bg-green-100 text-green-800 dark:bg-green-800 dark:text-green-100 rounded-full"
                                        >
                                            {{ reviewer.reviewsReceived }} reviews received
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </details>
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

<script setup lang="ts">
import type { ApexOptions } from "apexcharts";
import { createPinia } from "pinia";
import { computed, onMounted, ref } from "vue";
import VueApexCharts from "vue3-apexcharts";
import type { z } from "zod";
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
    userDetails: z.infer<typeof userDetailsOutputSchema>;
}

const props = defineProps<Props>();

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
    const userData = props.userDetails.users.find((u) => u.username === username);
    tooltipState.value = {
        show: true,
        x: event.clientX,
        y: event.clientY,
        username,
        userData: userData ?? null,
    };
};

const hideTooltip = () => {
    tooltipState.value.show = false;
};

const currentUserStars = computed(() => {
    const user = props.userDetails.users.find((u) => u.username === props.currentUser);
    return new Set(user?.starredProjects.map((p) => p.fullPath) ?? []);
});

const usersWithCommonStars = computed(() => {
    const currentUserProjects = currentUserStars.value;

    return props.userDetails.users
        .filter((user) => user.username !== props.currentUser)
        .map((user) => {
            const commonProjects = user.starredProjects.filter((p) => currentUserProjects.has(p.fullPath));

            return {
                username: user.username,
                avatarUrl: user.avatarUrl,
                organization: user.organization,
                commonProjectsCount: commonProjects.length,
                totalStarredCount: user.starredProjects.length,
                commonProjects,
            };
        })
        .filter((user) => user.commonProjectsCount > 0)
        .sort((a, b) => b.commonProjectsCount - a.commonProjectsCount);
});

const uniqueProjects = computed(() => {
    const projects = new Set<string>();
    const currentUser = props.userDetails.users.find((u) => u.username === props.currentUser);

    if (currentUser) {
        for (const project of currentUser.starredProjects) {
            projects.add(project.fullPath);
        }
    }

    for (const user of usersWithCommonStars.value) {
        for (const project of user.commonProjects) {
            projects.add(project.fullPath);
        }
    }

    return Array.from(projects);
});

const heatmapData = computed(() => {
    const data: { name: string; data: Array<{ x: string; y: number }> }[] = [];
    const projects = uniqueProjects.value;

    for (const username of users.value) {
        const user = props.userDetails.users.find((u) => u.username === username);
        const userStars = new Set(user?.starredProjects.map((p) => p.fullPath) ?? []);

        const series = {
            name: username,
            data: projects.map((project) => ({
                x: project.split("/").slice(-1)[0],
                y: userStars.has(project) ? 1 : 0,
            })),
        };

        data.push(series);
    }

    return data;
});

const heatmapOptions = computed(
    () =>
        ({
            chart: {
                type: "heatmap",
                height: 450,
                toolbar: { show: false },
                background: "transparent",
                foreColor: darkModeStore.isDark ? "#94a3b8" : "#475569",
                events: {
                    mounted: (chart) => {
                        const userIndex = users.value.indexOf(props.currentUser);
                        if (userIndex !== -1) {
                            const rowElement = chart.el.querySelectorAll(".apexcharts-series")[userIndex];
                            if (rowElement) {
                                rowElement.classList.add("current-user-row");
                            }
                        }
                    },
                },
            },
            dataLabels: {
                enabled: false,
            },
            colors: ["#3b82f6"],
            title: {
                text: `${usersWithCommonStars.value.length} Users with Common Starred Projects`,
                align: "center",
                style: {
                    fontSize: "18px",
                    color: darkModeStore.isDark ? "#94a3b8" : "#475569",
                },
            },
            tooltip: {
                theme: darkModeStore.isDark ? "dark" : "light",
                y: {
                    formatter: (val: number) => (val === 1 ? "⭐ Starred" : "Not starred"),
                },
            },
            grid: {
                padding: {
                    right: 20,
                },
            },
            xaxis: {
                labels: {
                    trim: true,
                    rotateAlways: true,
                    style: {
                        colors: darkModeStore.isDark ? "#94a3b8" : "#475569",
                    },
                },
            },
            yaxis: {
                labels: {
                    formatter: (val: number) => {
                        const value = String(val);
                        const userIndex = users.value.indexOf(props.currentUser);
                        const index = Math.floor(val);
                        return index === userIndex ? `👤 ${value}` : value;
                    },
                    style: {
                        colors: users.value.map((_, index) => {
                            const userIndex = users.value.indexOf(props.currentUser);
                            return index === userIndex
                                ? darkModeStore.isDark
                                    ? "#60a5fa"
                                    : "#2563eb"
                                : darkModeStore.isDark
                                  ? "#94a3b8"
                                  : "#475569";
                        }),
                    },
                },
            },
            plotOptions: {
                heatmap: {
                    radius: 2,
                    enableShades: false,
                    colorScale: {
                        ranges: [
                            {
                                from: 0,
                                to: 0,
                                color: darkModeStore.isDark ? "#1e293b" : "#f1f5f9",
                                name: "Not starred",
                            },
                            {
                                from: 1,
                                to: 1,
                                color: "#3b82f6",
                                name: "Starred",
                            },
                        ],
                    },
                },
            },
        }) satisfies ApexOptions,
);

const users = computed(() => [props.currentUser, ...usersWithCommonStars.value.slice(0, 9).map((u) => u.username)]);

const truncate = (text: string, maxLength: number) => {
    return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
};
</script>

<template>
    <div
        class="p-6 bg-white dark:bg-neutral-950 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-gl-card"
    >
        <div class="space-y-6">
            <h2 class="text-2xl font-bold text-neutral-900 dark:text-neutral-100">Starred Projects</h2>
            <!-- Heatmap Chart -->
            <div
                class="bg-white dark:bg-neutral-900/50 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-x-auto"
            >
                <VueApexCharts type="heatmap" height="450" :options="heatmapOptions" :series="heatmapData" />

                <div class="-mt-5 px-2">
                    <span class="text-sm text-neutral-600 dark:text-neutral-400">
                        Out of all of your Merged Requests, Issues, and Epics,
                        {{ usersWithCommonStars.length }} people have starred the same projects as you!
                    </span>
                </div>

                <!-- Top Users with Common Stars -->
                <div class="mt-4 flex flex-wrap gap-2">
                    <div
                        v-for="user in usersWithCommonStars.slice(0, 8)"
                        :key="user.username"
                        class="flex items-center gap-2 bg-neutral-100 dark:bg-neutral-800 p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-blue-500 transition-colors"
                        @mouseenter="showTooltip($event, user.username)"
                        @mouseleave="hideTooltip"
                    >
                        <img
                            :src="formatAvatarUrl(user.avatarUrl) ?? ''"
                            :alt="user.username"
                            width="24"
                            height="24"
                            loading="lazy"
                            decoding="async"
                            class="w-6 h-6 rounded-full ring-1 ring-neutral-300 dark:ring-neutral-600"
                        />
                        <div class="min-w-0">
                            <p class="text-xs font-medium text-neutral-900 dark:text-neutral-200 truncate">
                                {{ truncate(user.username, 20) }}
                            </p>
                            <p class="text-[10px] text-neutral-600 dark:text-neutral-400">
                                {{ user.commonProjectsCount }} common stars
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Detailed List -->
            <div class="space-y-4">
                <details class="group">
                    <summary
                        class="flex items-center p-2 bg-white dark:bg-neutral-900/50 rounded cursor-pointer hover:bg-neutral-200/80 dark:hover:bg-neutral-800/70 transition-colors"
                    >
                        <span class="font-bold dark:text-white truncate">Users with Common Interests</span>
                        <span class="ml-2 text-neutral-600 dark:text-neutral-400 flex-shrink-0">
                            ({{ usersWithCommonStars.length }} people)
                        </span>
                    </summary>
                    <div class="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div
                            v-for="user in usersWithCommonStars"
                            :key="user.username"
                            class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg hover:bg-neutral-200/80 dark:hover:bg-neutral-800/70 transition-colors"
                            @mouseenter="showTooltip($event, user.username)"
                            @mouseleave="hideTooltip"
                        >
                            <div class="flex items-start gap-3">
                                <img
                                    :src="formatAvatarUrl(user.avatarUrl) ?? ''"
                                    :alt="user.username"
                                    width="40"
                                    height="40"
                                    loading="lazy"
                                    decoding="async"
                                    class="w-10 h-10 rounded-full ring-1 ring-neutral-300 dark:ring-neutral-600 flex-shrink-0"
                                />
                                <div class="flex-1 min-w-0">
                                    <div class="flex flex-wrap items-center gap-2">
                                        <a
                                            :href="`https://gitlab.com/${user.username}`"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            class="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 hover:underline font-medium truncate"
                                        >
                                            @{{ user.username }}
                                        </a>
                                        <span class="text-neutral-600 dark:text-neutral-400">•</span>
                                        <span class="text-neutral-600 dark:text-neutral-400 truncate">{{
                                            user.organization || "Independent"
                                        }}</span>
                                    </div>
                                    <div class="mt-2 flex flex-wrap gap-2">
                                        <span
                                            class="px-2 py-1 text-sm bg-blue-100 text-blue-800 dark:bg-blue-800 dark:text-blue-100 rounded-full"
                                        >
                                            {{ user.commonProjectsCount }} common stars
                                        </span>
                                        <span
                                            class="px-2 py-1 text-sm bg-neutral-100 text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100 rounded-full"
                                        >
                                            {{ user.totalStarredCount }} total stars
                                        </span>
                                    </div>
                                    <div class="mt-2">
                                        <p class="text-sm text-neutral-600 dark:text-neutral-400">Common projects:</p>
                                        <div class="mt-1 flex flex-wrap gap-1">
                                            <a
                                                v-for="project in user.commonProjects.slice(0, 3)"
                                                :key="project.fullPath"
                                                :href="`https://gitlab.com/${project.fullPath}`"
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                class="text-xs px-2 py-0.5 bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded hover:bg-neutral-300 dark:hover:bg-neutral-700 transition-colors truncate max-w-[200px]"
                                            >
                                                {{ project.name }}
                                            </a>
                                            <span
                                                v-if="user.commonProjects.length > 3"
                                                class="text-xs px-2 py-0.5 bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded"
                                            >
                                                +{{ user.commonProjects.length - 3 }} more
                                            </span>
                                        </div>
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

<style>
.current-user-row rect {
    stroke: #60a5fa;
    stroke-width: 2;
}

.dark .current-user-row rect {
    stroke: #3b82f6;
}
</style>

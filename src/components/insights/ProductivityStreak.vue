<script setup lang="ts">
import { gsap } from "gsap";
import { computed, onMounted, ref } from "vue";
import type { z } from "zod";
import type { epicsSchema } from "../../node/epics/epics_etl";
import type { issuesSchema } from "../../node/issues/issue_etl";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";
import { activityDays, daysInYear } from "../../utils/activityDays";

type MergeRequests = z.infer<typeof mergeRequestsSchema>;
type Issues = z.infer<typeof issuesSchema>;
type Epics = z.infer<typeof epicsSchema>;

const props = defineProps<{
    authoredMergeRequests: MergeRequests;
    reviewedMergeRequests: MergeRequests;
    issues: Issues;
    epics?: Epics;
    gitlabYear: string;
}>();

const containerRef = ref<HTMLElement | null>(null);
const animatedStreak = ref(0);
const animatedCurrent = ref(0);

// Get all active dates
const activeDates = computed(() => Array.from(activityDays(props, props.gitlabYear).keys()).sort());

// Calculate longest streak
const longestStreak = computed(() => {
    const dates = activeDates.value;
    if (dates.length === 0) return { days: 0, start: "", end: "" };

    let maxStreak = 1;
    let currentStreak = 1;
    let maxStart = dates[0];
    let maxEnd = dates[0];
    let currentStart = dates[0];

    for (let i = 1; i < dates.length; i++) {
        const prev = new Date(dates[i - 1]);
        const curr = new Date(dates[i]);
        const diffDays = Math.floor((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));

        if (diffDays === 1) {
            currentStreak++;
            if (currentStreak > maxStreak) {
                maxStreak = currentStreak;
                maxStart = currentStart;
                maxEnd = dates[i];
            }
        } else {
            currentStreak = 1;
            currentStart = dates[i];
        }
    }

    return { days: maxStreak, start: maxStart, end: maxEnd };
});

// Calculate current streak (from most recent date)
const currentStreak = computed(() => {
    const dates = activeDates.value;
    if (dates.length === 0) return 0;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let streak = 0;
    for (let i = dates.length - 1; i >= 0; i--) {
        const date = new Date(dates[i]);
        date.setHours(0, 0, 0, 0);
        const diffDays = Math.floor((today.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));

        if (diffDays === streak || diffDays === streak + 1) {
            streak++;
        } else {
            break;
        }
    }

    return streak;
});

// Format date
const formatDate = (dateStr: string) => {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

// Calculate busiest day of week
const busiestDay = computed(() => {
    const dayCounts = [0, 0, 0, 0, 0, 0, 0]; // Sun-Sat
    activeDates.value.forEach((dateStr) => {
        const date = new Date(dateStr);
        dayCounts[date.getDay()]++;
    });
    const maxCount = Math.max(...dayCounts);
    const maxDay = dayCounts.indexOf(maxCount);
    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    return { day: dayNames[maxDay], count: maxCount };
});

// Calculate consistency (percentage of days active in the year)
const consistency = computed(() => {
    const totalDays = activeDates.value.length;
    const percent = Math.round((totalDays / daysInYear(props.gitlabYear)) * 100);
    return { totalDays, percent };
});

// Get most productive month
const mostProductiveMonth = computed(() => {
    const monthCounts = new Array(12).fill(0);
    activeDates.value.forEach((dateStr) => {
        const date = new Date(dateStr);
        if (date.getFullYear().toString() === props.gitlabYear) {
            monthCounts[date.getMonth()]++;
        }
    });
    const maxCount = Math.max(...monthCounts);
    const maxMonth = monthCounts.indexOf(maxCount);
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return { month: monthNames[maxMonth], count: maxCount };
});

onMounted(() => {
    if (containerRef.value) {
        gsap.fromTo(
            containerRef.value,
            { opacity: 0, y: 30 },
            { opacity: 1, y: 0, duration: 0.8, ease: "power2.out", delay: 0.1 },
        );
    }

    // Animate numbers
    gsap.to(animatedStreak, {
        value: longestStreak.value.days,
        duration: 2,
        ease: "power2.out",
        onUpdate: () => {
            animatedStreak.value = Math.round(animatedStreak.value);
        },
    });

    gsap.to(animatedCurrent, {
        value: currentStreak.value,
        duration: 1.5,
        ease: "power2.out",
        delay: 0.5,
        onUpdate: () => {
            animatedCurrent.value = Math.round(animatedCurrent.value);
        },
    });
});
</script>

<template>
    <div ref="containerRef" class="p-6 h-full">
        <h2 class="text-xl font-bold text-neutral-900 dark:text-white mb-1">Productivity Streak</h2>
        <p class="text-sm text-neutral-500 dark:text-neutral-400 mb-6">Your longest consecutive contribution days</p>

        <div class="flex flex-col items-center justify-center py-4">
            <!-- Fire animation for streak -->
            <div class="relative mb-4">
                <div class="text-6xl animate-bounce-slow">🔥</div>
                <div class="absolute -top-2 -right-2 text-2xl animate-pulse">✨</div>
            </div>

            <div
                class="text-6xl font-black text-transparent bg-clip-text bg-gradient-to-r from-orange-500 to-red-500 mb-2"
            >
                {{ animatedStreak }} days
            </div>

            <div class="text-sm text-neutral-500 dark:text-neutral-400 mb-6">
                <span v-if="longestStreak.start && longestStreak.end">
                    {{ formatDate(longestStreak.start) }} - {{ formatDate(longestStreak.end) }}
                </span>
            </div>
        </div>

        <!-- Additional Stats -->
        <div class="mt-6 space-y-3">
            <!-- Busiest Day -->
            <div
                class="flex items-center justify-between p-3 rounded-lg bg-gradient-to-r from-orange-50 to-red-50 dark:from-orange-900/30 dark:to-red-900/30 border border-orange-200 dark:border-orange-800"
            >
                <div class="flex items-center gap-3">
                    <div class="text-2xl">📅</div>
                    <div>
                        <div class="text-xs text-neutral-500 dark:text-neutral-400">Favorite Day</div>
                        <div class="text-sm font-bold text-neutral-900 dark:text-white">{{ busiestDay.day }}</div>
                    </div>
                </div>
                <div class="text-right">
                    <div class="text-lg font-bold text-orange-600 dark:text-orange-400">{{ busiestDay.count }}</div>
                    <div class="text-xs text-neutral-500 dark:text-neutral-400">days</div>
                </div>
            </div>

            <!-- Most Productive Month -->
            <div
                class="flex items-center justify-between p-3 rounded-lg bg-gradient-to-r from-purple-50 to-indigo-50 dark:from-purple-900/30 dark:to-indigo-900/30 border border-purple-200 dark:border-purple-800"
            >
                <div class="flex items-center gap-3">
                    <div class="text-2xl">🗓️</div>
                    <div>
                        <div class="text-xs text-neutral-500 dark:text-neutral-400">Top Month</div>
                        <div class="text-sm font-bold text-neutral-900 dark:text-white">
                            {{ mostProductiveMonth.month }}
                        </div>
                    </div>
                </div>
                <div class="text-right">
                    <div class="text-lg font-bold text-purple-600 dark:text-purple-400">
                        {{ mostProductiveMonth.count }}
                    </div>
                    <div class="text-xs text-neutral-500 dark:text-neutral-400">days</div>
                </div>
            </div>

            <!-- Consistency -->
            <div
                class="flex items-center justify-between p-3 rounded-lg bg-gradient-to-r from-emerald-50 to-green-50 dark:from-emerald-900/30 dark:to-green-900/30 border border-emerald-200 dark:border-emerald-800"
            >
                <div class="flex items-center gap-3">
                    <div class="text-2xl">📊</div>
                    <div>
                        <div class="text-xs text-neutral-500 dark:text-neutral-400">Consistency</div>
                        <div class="text-sm font-bold text-neutral-900 dark:text-white">
                            {{ consistency.percent }}% of year
                        </div>
                    </div>
                </div>
                <div class="text-right">
                    <div class="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                        {{ consistency.totalDays }}
                    </div>
                    <div class="text-xs text-neutral-500 dark:text-neutral-400">active days</div>
                </div>
            </div>
        </div>
    </div>
</template>

<style scoped>
@keyframes bounce-slow {
    0%,
    100% {
        transform: translateY(0);
    }
    50% {
        transform: translateY(-10px);
    }
}

.animate-bounce-slow {
    animation: bounce-slow 2s ease-in-out infinite;
}
</style>

<script setup lang="ts">
import { RadarChart } from "echarts/charts";
import { LegendComponent, RadarComponent, TitleComponent, TooltipComponent } from "echarts/components";
import { use } from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { gsap } from "gsap";
import { computed, onMounted, ref } from "vue";
import VChart from "vue-echarts";
import type { z } from "zod";
import type { mergeRequestsSchema } from "../../node/merge_request/merge_request_etl";
import type { userInfoSchema } from "../../node/user_info/user_etl";

use([CanvasRenderer, RadarChart, TitleComponent, TooltipComponent, LegendComponent, RadarComponent]);

type MergeRequests = z.infer<typeof mergeRequestsSchema>;
type UserInfo = z.infer<typeof userInfoSchema>;

const props = defineProps<{
    authoredMergeRequests: MergeRequests;
    reviewedMergeRequests: MergeRequests;
    userInfo: UserInfo;
}>();

const containerRef = ref<HTMLElement | null>(null);
const isDark = ref(false);

// Calculate collaboration scores
const collaboratorScores = computed(() => {
    const scores = new Map<string, { reviews: number; coauthored: number; comments: number }>();

    // Reviews received from others (only public MRs have reviewer info)
    props.authoredMergeRequests.publicMergeRequests.forEach((mr) => {
        mr.reviewerUsernames.forEach((reviewer: string) => {
            if (reviewer !== props.userInfo.username && reviewer !== "gitlab-bot") {
                const existing = scores.get(reviewer) || { reviews: 0, coauthored: 0, comments: 0 };
                existing.reviews++;
                scores.set(reviewer, existing);
            }
        });
    });

    // Reviews given to others (only public MRs have author info)
    props.reviewedMergeRequests.publicMergeRequests.forEach((mr) => {
        if (mr.authorUsername !== props.userInfo.username && mr.authorUsername !== "gitlab-bot") {
            const existing = scores.get(mr.authorUsername) || { reviews: 0, coauthored: 0, comments: 0 };
            existing.reviews++;
            scores.set(mr.authorUsername, existing);
        }
    });

    // Co-authored work (both public and private have commitCounts)
    [...props.authoredMergeRequests.publicMergeRequests, ...props.authoredMergeRequests.privateMergeRequests].forEach(
        (mr) => {
            mr.commitCounts.forEach((commit) => {
                if (commit.author !== props.userInfo.username && commit.author !== "gitlab-bot") {
                    const existing = scores.get(commit.author) || { reviews: 0, coauthored: 0, comments: 0 };
                    existing.coauthored += commit.numberOfCommits;
                    scores.set(commit.author, existing);
                }
            });
        },
    );

    // Comments exchanged (both public and private have commentCounts)
    [...props.authoredMergeRequests.publicMergeRequests, ...props.authoredMergeRequests.privateMergeRequests].forEach(
        (mr) => {
            mr.commentCounts.forEach((comment) => {
                if (comment.author !== props.userInfo.username && comment.author !== "gitlab-bot") {
                    const existing = scores.get(comment.author) || { reviews: 0, coauthored: 0, comments: 0 };
                    existing.comments += comment.numberOfComments;
                    scores.set(comment.author, existing);
                }
            });
        },
    );

    return scores;
});

// Get top collaborators
const topCollaborators = computed(() => {
    const entries = Array.from(collaboratorScores.value.entries())
        .map(([name, scores]) => ({
            name,
            total: scores.reviews * 2 + scores.coauthored + scores.comments,
            ...scores,
        }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 5);

    return entries;
});

// Radar chart data
const radarOption = computed(() => {
    if (topCollaborators.value.length === 0) {
        return {
            title: {
                text: "No collaboration data yet",
                left: "center",
                top: "center",
                textStyle: { color: "#9ca3af" },
            },
        };
    }

    const maxReviews = Math.max(...topCollaborators.value.map((c) => c.reviews), 1);
    const maxCoauthored = Math.max(...topCollaborators.value.map((c) => c.coauthored), 1);
    const maxComments = Math.max(...topCollaborators.value.map((c) => c.comments), 1);

    return {
        tooltip: {
            backgroundColor: isDark.value ? "rgba(23, 23, 23, 0.95)" : "rgba(0, 0, 0, 0.8)",
            borderColor: "transparent",
            textStyle: { color: isDark.value ? "#e5e5e5" : "#fff" },
        },
        legend: {
            data: topCollaborators.value.map((c) => c.name),
            bottom: 0,
            textStyle: { color: isDark.value ? "#a3a3a3" : "#9ca3af", fontSize: 10 },
            type: "scroll",
        },
        radar: {
            indicator: [
                { name: "Reviews", max: maxReviews },
                { name: "Co-authored", max: maxCoauthored },
                { name: "Comments", max: maxComments },
            ],
            radius: "60%",
            center: ["50%", "45%"],
            axisName: {
                color: isDark.value ? "#a3a3a3" : "#9ca3af",
            },
            splitArea: {
                areaStyle: {
                    color: isDark.value
                        ? [
                              "rgba(252, 109, 38, 0.05)",
                              "rgba(252, 109, 38, 0.08)",
                              "rgba(252, 109, 38, 0.11)",
                              "rgba(252, 109, 38, 0.14)",
                          ]
                        : [
                              "rgba(252, 109, 38, 0.02)",
                              "rgba(252, 109, 38, 0.04)",
                              "rgba(252, 109, 38, 0.06)",
                              "rgba(252, 109, 38, 0.08)",
                          ],
                },
            },
            axisLine: {
                lineStyle: { color: isDark.value ? "rgba(163, 163, 163, 0.3)" : "rgba(156, 163, 175, 0.3)" },
            },
            splitLine: {
                lineStyle: { color: isDark.value ? "rgba(163, 163, 163, 0.2)" : "rgba(156, 163, 175, 0.2)" },
            },
        },
        series: [
            {
                type: "radar",
                data: topCollaborators.value.map((c, i) => ({
                    value: [c.reviews, c.coauthored, c.comments],
                    name: c.name,
                    symbol: "circle",
                    symbolSize: 6,
                    lineStyle: { width: 2 },
                    areaStyle: { opacity: 0.2 },
                    animationDuration: 1500 + i * 200,
                    animationEasing: "elasticOut",
                })),
            },
        ],
        color: ["#fc6d26", "#fca326", "#6b4fbb", "#e24329", "#db3b21"],
    };
});

onMounted(() => {
    // Check for dark mode
    isDark.value = document.documentElement.classList.contains("dark");

    // Watch for dark mode changes
    const observer = new MutationObserver(() => {
        isDark.value = document.documentElement.classList.contains("dark");
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    if (containerRef.value) {
        gsap.fromTo(
            containerRef.value,
            { opacity: 0, y: 30 },
            { opacity: 1, y: 0, duration: 0.8, ease: "power2.out", delay: 0.5 },
        );
    }
});
</script>

<template>
    <div ref="containerRef" class="p-6 h-full flex flex-col">
        <div class="mb-4">
            <h2 class="text-xl font-bold text-neutral-900 dark:text-white mb-1">Top Collaborators</h2>
            <p class="text-sm text-neutral-500 dark:text-neutral-400">People you work with most</p>
        </div>

        <div class="flex-1 min-h-[300px]">
            <VChart :option="radarOption" autoresize class="w-full h-full" />
        </div>

        <!-- Collaborator list -->
        <div class="mt-4 space-y-2">
            <div
                v-for="(collab, index) in topCollaborators.slice(0, 3)"
                :key="collab.name"
                class="flex items-center gap-3 p-2 rounded-lg bg-white dark:bg-neutral-900/50"
            >
                <div
                    class="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center text-white text-sm font-bold"
                >
                    {{ index + 1 }}
                </div>
                <div class="flex-1 min-w-0">
                    <div class="text-sm font-medium text-neutral-900 dark:text-white truncate">@{{ collab.name }}</div>
                    <div class="text-xs text-neutral-500 dark:text-neutral-400">
                        {{ collab.reviews }} reviews · {{ collab.comments }} comments
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

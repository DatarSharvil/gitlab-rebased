<template>
    <div class="border border-neutral-200 dark:border-neutral-800 mt-2">
        <details class="group [&_summary::-webkit-details-marker]:hidden" @toggle="handleToggle">
            <summary
                class="flex items-center justify-between p-2 bg-white dark:bg-neutral-900/50 rounded cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-inset transition-all duration-200"
            >
                <div class="flex items-center">
                    <span class="font-bold dark:text-white truncate">{{ title }}</span>
                    <span class="ml-2 text-neutral-600 dark:text-neutral-400 flex-shrink-0"
                        >({{ issues.length }} Issues)</span
                    >
                </div>
                <svg
                    class="w-6 h-6 transition-transform group-open:rotate-180 text-neutral-700 dark:text-white"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                >
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                </svg>
            </summary>
            <div
                class="mt-1 p-2 space-y-4 overflow-hidden transition-[height] duration-300 ease-in-out"
                :class="{ 'h-0': !isOpen, 'h-auto': isOpen }"
            >
                <div
                    v-for="issue in issues"
                    :key="issue.webUrl"
                    class="p-4 bg-white dark:bg-neutral-900/50 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-md transition-all duration-200"
                >
                    <div class="flex flex-col">
                        <a
                            :href="issue.webUrl"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 hover:underline break-words font-medium"
                        >
                            {{ issue.title }}
                        </a>
                        <div class="mt-2 text-sm text-neutral-600 dark:text-neutral-300 flex items-center gap-4">
                            <a
                                :href="`https://gitlab.com/${issue.authorUsername}`"
                                target="_blank"
                                rel="noopener noreferrer"
                                class="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 hover:underline"
                            >
                                @{{ issue.authorUsername }}
                            </a>
                            <span>•</span>
                            <span>{{ new Date(issue.createdAt).toLocaleDateString() }}</span>
                            <span>•</span>
                            <span class="flex items-center gap-1">
                                {{
                                    issue.commentCounts.reduce((sum, count) => sum + count.numberOfComments, 0)
                                }}
                                comments
                            </span>
                            <span v-if="issue.weight !== null">•</span>
                            <span v-if="issue.weight !== null" class="flex items-center gap-1">
                                Weight: {{ issue.weight }}
                            </span>
                        </div>
                    </div>
                </div>
                <div v-if="privateIssues && privateIssues.length > 0">
                    <div class="p-4 bg-white dark:bg-neutral-800 rounded-lg">
                        <span class="text-neutral-600 dark:text-neutral-400">
                            {{ privateIssues.length }} private issues
                        </span>
                        <div
                            v-for="issue in privateIssues"
                            :key="issue.issueId"
                            class="mt-2 text-sm text-neutral-500 dark:text-neutral-400"
                        >
                            {{ issue.issueId }}
                        </div>
                    </div>
                </div>
            </div>
        </details>
    </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import type { z } from "zod";
import type { issuesSchema } from "../node/issues/issue_etl";

type Issue = z.infer<typeof issuesSchema>["publicIssues"][number];
type PrivateIssue = z.infer<typeof issuesSchema>["privateIssues"][number];

const isOpen = ref(false);
const handleToggle = (e: Event) => {
    const details = e.target as HTMLDetailsElement;
    isOpen.value = details.open;
    emit("toggle", details.open);
};

const emit = defineEmits(["toggle"]);

defineProps<{
    title: string;
    issues: Issue[];
    privateIssues?: PrivateIssue[];
}>();
</script>

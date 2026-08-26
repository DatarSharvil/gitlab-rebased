<script setup lang="ts">
import { computed, ref, watch } from "vue";
import MS from "vue-multiselect";
import type { Epic, Issue, MergeRequest } from "../../../../shared/GitLabNetworkSchema";
import "vue-multiselect/dist/vue-multiselect.css";

interface Props {
    epics: Epic[];
    issues: Issue[];
    mergeRequests: MergeRequest[];
}

interface SelectOption {
    id: string;
    title: string;
    isPrivate: boolean;
}

interface ProjectOption {
    id: string;
    fullPath: string;
}

const props = defineProps<Props>();
const emit = defineEmits(["update:filters"]);

const Multiselect = MS;

const selectedEpicOptions = ref<SelectOption[]>([]);
const selectedIssueOptions = ref<SelectOption[]>([]);
const selectedMrOptions = ref<SelectOption[]>([]);
const selectedProjectOptions = ref<ProjectOption[]>([]);

const epicOptions = props.epics.map((epic) => ({
    id: epic.id,
    title: epic.isPrivate ? "Private Epic" : epic.title,
    isPrivate: epic.isPrivate,
}));

const issueOptions = props.issues.map((issue) => ({
    id: issue.id,
    title: issue.isPrivate ? "Private Issue" : issue.title,
    isPrivate: issue.isPrivate,
}));

const mrOptions = props.mergeRequests.map((mr) => ({
    id: mr.id,
    title: mr.isPrivate ? "Private Merge Request" : mr.title,
    isPrivate: mr.isPrivate,
}));

const projectOptions = computed(() => {
    const uniqueProjects = new Map<string, ProjectOption>();

    for (const issue of props.issues) {
        if (!issue.isPrivate && issue.projectGid && issue.projectFullPath) {
            uniqueProjects.set(issue.projectGid, {
                id: issue.projectGid,
                fullPath: issue.projectFullPath,
            });
        }
    }

    for (const mr of props.mergeRequests) {
        if (!mr.isPrivate && mr.projectGid && mr.projectFullPath) {
            uniqueProjects.set(mr.projectGid, {
                id: mr.projectGid,
                fullPath: mr.projectFullPath,
            });
        }
    }

    return Array.from(uniqueProjects.values());
});

const customLabel = (option: SelectOption) => (option.isPrivate ? "Private Epic" : option.title);
const customIssueLabel = (option: SelectOption) => (option.isPrivate ? "Private Issue" : option.title);
const customMrLabel = (option: SelectOption) => (option.isPrivate ? "Private Merge Request" : option.title);
const customProjectLabel = (option: ProjectOption) => option.fullPath;

watch(
    [selectedEpicOptions, selectedIssueOptions, selectedMrOptions, selectedProjectOptions],
    () => {
        const selectedEpics = selectedEpicOptions.value.map((option) => option.id);
        const selectedIssues = selectedIssueOptions.value.map((option) => option.id);
        const selectedMrs = selectedMrOptions.value.map((option) => option.id);
        const selectedProjects = selectedProjectOptions.value.map((option) => option.id);

        emit("update:filters", {
            selectedEpics,
            selectedIssues,
            selectedMrs,
            selectedProjects,
        });
    },
    { immediate: true },
);
</script>

<template>
    <div class="space-y-4">
        <h3 class="text-sm font-semibold text-neutral-900 dark:text-white mb-3">Specific Filters</h3>

        <!-- Project Filter -->
        <div>
            <label class="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                Filter by Projects
            </label>
            <Multiselect
                v-model="selectedProjectOptions"
                :options="projectOptions"
                :multiple="true"
                :close-on-select="false"
                track-by="id"
                label="fullPath"
                placeholder="Select projects"
                :custom-label="customProjectLabel"
            />
        </div>

        <!-- Epic Filter -->
        <div>
            <label class="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2"> Search Epics </label>
            <Multiselect
                v-model="selectedEpicOptions"
                :options="epicOptions"
                :multiple="true"
                :close-on-select="false"
                track-by="id"
                label="title"
                placeholder="Select epics"
                :custom-label="customLabel"
            />
        </div>

        <!-- Issue Filter -->
        <div>
            <label class="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2"> Search Issues </label>
            <Multiselect
                v-model="selectedIssueOptions"
                :options="issueOptions"
                :multiple="true"
                :close-on-select="false"
                track-by="id"
                label="title"
                placeholder="Select issues"
                :custom-label="customIssueLabel"
            />
        </div>

        <!-- MR Filter -->
        <div>
            <label class="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                Search Merge Requests
            </label>
            <Multiselect
                v-model="selectedMrOptions"
                :options="mrOptions"
                :multiple="true"
                :close-on-select="false"
                track-by="id"
                label="title"
                placeholder="Select merge requests"
                :custom-label="customMrLabel"
            />
        </div>
    </div>
</template>

<style scoped>
@import "tailwindcss";

/* Reuse the same multiselect styles from TopLevelFilters */
:deep(.multiselect) {
    @apply border border-neutral-200 dark:border-neutral-800 rounded-lg shadow-sm bg-white dark:bg-neutral-950;
}

:deep(.multiselect__tags) {
    @apply bg-white dark:bg-neutral-950 border-none rounded-lg px-3 py-2 min-h-[42px] flex flex-wrap items-center gap-1;
    padding-right: 30px;
}

:deep(.multiselect__tag) {
    @apply bg-blue-500 text-white rounded-lg py-1.5 pl-3 pr-6 mr-2 mb-1.5 text-sm relative whitespace-normal break-words max-w-full;
    line-height: 1.2;
    display: inline-flex;
    align-items: center;
}

:deep(.multiselect__tag-icon) {
    @apply hover:bg-blue-600 rounded-r-lg absolute right-0 top-0 bottom-0 w-6 flex items-center justify-center;
    line-height: 1;
}

:deep(.multiselect__input) {
    @apply bg-transparent dark:text-neutral-100 border-none text-base py-1 m-0;
}

:deep(.multiselect__single) {
    @apply bg-transparent dark:text-neutral-100 border-none text-base py-1 m-0;
}

:deep(.multiselect__content-wrapper) {
    @apply bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg shadow-lg mt-1;
}

:deep(.multiselect__option) {
    @apply px-3 py-2.5 text-base text-neutral-900 dark:text-neutral-100;
}

:deep(.multiselect__option--highlight) {
    @apply bg-blue-500 text-white;
}

:deep(.multiselect__option--selected) {
    @apply bg-blue-500 text-white;
}

:deep(.multiselect__option--selected.multiselect__option--highlight) {
    @apply bg-blue-600 text-white;
}

:deep(.multiselect__placeholder) {
    @apply text-neutral-500 dark:text-neutral-400 text-base m-0 py-1 px-0;
}
</style>

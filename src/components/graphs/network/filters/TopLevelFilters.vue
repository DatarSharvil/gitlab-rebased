<script setup lang="ts">
import { computed, ref, watch } from "vue";
import MS from "vue-multiselect";
import type { Epic, Issue, MergeRequest } from "../../../../shared/GitLabNetworkSchema";
import "vue-multiselect/dist/vue-multiselect.css";
import * as Graph from "../graph";
import UserPrompt from "../UserPrompt.vue";
import { getFilteredData } from "../utils/filterUtils";
import { validateNodeCount } from "../utils/nodeCount";
import SpecificFilters from "./SpecificFilters.vue";

interface Props {
    epics: Epic[];
    issues: Issue[];
    mergeRequests: MergeRequest[];
    computedGraphData: Graph.GraphData;
}

export interface UpdateFiltersEvent {
    selectedMrTypes: string[];
    showUserCreatedEpics: boolean;
    showUserCreatedIssues: boolean;
    selectedEpics: string[];
    selectedIssues: string[];
    selectedMrs: string[];
    selectedProjects: string[];
}

const props = defineProps<Props>();
const emit = defineEmits(["update:filters"]);

const Multiselect = MS;

const selectedMrTypes = ref<string[]>(["Authored"]);
const showUserCreatedEpics = ref(false);
const showUserCreatedIssues = ref(false);
const selectedEpics = ref<string[]>([]);
const selectedIssues = ref<string[]>([]);
const selectedMrs = ref<string[]>([]);
const selectedProjects = ref<string[]>([]);

const isMultiselectOpen = ref(false);
const showNodeCountWarning = ref(false);

const pendingChanges = ref<UpdateFiltersEvent | null>(null);

/**
 * We re-render the graph when the filters change.
 * We reuse the same logic for filtering the data and computing the graph data.
 * See where getFilteredData is called in GitLabNetworkGraphFilters.vue.
 */
const validateFilters = (changes: UpdateFiltersEvent) => {
    const filteredData = getFilteredData(
        props.epics,
        props.issues,
        props.mergeRequests,
        props.computedGraphData,
        changes,
    );

    const tempGraphData = Graph.computeGraphData(filteredData);

    if (!validateNodeCount(tempGraphData)) {
        showNodeCountWarning.value = true;
        pendingChanges.value = changes;
        return false;
    }
    return true;
};

const updateFilters = (changes: UpdateFiltersEvent) => {
    if (validateFilters(changes)) {
        emit("update:filters", changes);
    }
};

const handleSpecificFiltersUpdate = (specificFilters: {
    selectedEpics: string[];
    selectedIssues: string[];
    selectedMrs: string[];
    selectedProjects: string[];
}) => {
    selectedEpics.value = specificFilters.selectedEpics;
    selectedIssues.value = specificFilters.selectedIssues;
    selectedMrs.value = specificFilters.selectedMrs;
    selectedProjects.value = specificFilters.selectedProjects;

    // No need to manually call updateFilters here as the watch will handle it
};

watch(
    [
        selectedMrTypes,
        showUserCreatedEpics,
        showUserCreatedIssues,
        selectedEpics,
        selectedIssues,
        selectedMrs,
        selectedProjects,
    ],
    () => {
        const changes = {
            selectedMrTypes: selectedMrTypes.value,
            showUserCreatedEpics: showUserCreatedEpics.value,
            showUserCreatedIssues: showUserCreatedIssues.value,
            selectedEpics: selectedEpics.value,
            selectedIssues: selectedIssues.value,
            selectedMrs: selectedMrs.value,
            selectedProjects: selectedProjects.value,
        };
        updateFilters(changes);
    },
    { immediate: true },
);

const handleOpen = () => {
    isMultiselectOpen.value = true;
};

const handleClose = () => {
    isMultiselectOpen.value = false;
};

const mrTypes = computed(() => {
    const types = new Set<string>();
    for (const mr of props.mergeRequests) {
        for (const type of mr.mrType) {
            types.add(type);
        }
    }
    return Array.from(types);
});

const confirmLargeNodeCount = () => {
    showNodeCountWarning.value = false;
    if (pendingChanges.value) {
        emit("update:filters", pendingChanges.value);
        pendingChanges.value = null;
    }
};

const cancelLargeNodeCount = () => {
    showNodeCountWarning.value = false;
    pendingChanges.value = null;

    selectedMrTypes.value = props.computedGraphData ? ["Authored", "Assigned", "Reviewed"] : [];
    showUserCreatedEpics.value = false;
    showUserCreatedIssues.value = false;
    selectedEpics.value = [];
    selectedIssues.value = [];
    selectedMrs.value = [];
};

const handleEpicChange = (event: Event) => {
    const target = event.target as HTMLInputElement;
    showUserCreatedEpics.value = target.checked;
    const changes = {
        selectedMrTypes: selectedMrTypes.value,
        showUserCreatedEpics: showUserCreatedEpics.value,
        showUserCreatedIssues: showUserCreatedIssues.value,
        selectedEpics: selectedEpics.value,
        selectedIssues: selectedIssues.value,
        selectedMrs: selectedMrs.value,
        selectedProjects: selectedProjects.value,
    };
    updateFilters(changes);
};

const handleIssueChange = (event: Event) => {
    const target = event.target as HTMLInputElement;
    showUserCreatedIssues.value = target.checked;
    const changes = {
        selectedMrTypes: selectedMrTypes.value,
        showUserCreatedEpics: showUserCreatedEpics.value,
        showUserCreatedIssues: showUserCreatedIssues.value,
        selectedEpics: selectedEpics.value,
        selectedIssues: selectedIssues.value,
        selectedMrs: selectedMrs.value,
        selectedProjects: selectedProjects.value,
    };
    updateFilters(changes);
};
</script>

<template>
    <div class="space-y-6">
        <!-- Header -->
        <div class="border-b border-neutral-200 dark:border-neutral-800 pb-4 text-xs">
            <ul class="mt-1 text-sm text-neutral-500 dark:text-neutral-400 space-y-1">
                <li class="flex items-center">
                    <span class="mr-2">•</span>
                    Zoom in to see titles
                </li>
                <li class="flex items-center">
                    <span class="mr-2">•</span>
                    Double click to see details
                </li>
                <li class="flex items-center">
                    <span class="mr-2">•</span>
                    Triple click to select all nodes and drag them
                </li>
            </ul>
        </div>

        <div>
            <h3 class="text-lg font-medium text-neutral-900 dark:text-white">Content Filters</h3>
            <span class="flex items-center text-sm text-neutral-500 dark:text-neutral-400">
                Filter the graph based on your content and interactions!
            </span>
        </div>

        <!-- MR Types Filter -->
        <div>
            <label class="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
                MRs you've worked on
            </label>
            <Multiselect
                v-model="selectedMrTypes"
                :options="mrTypes"
                :multiple="true"
                :close-on-select="false"
                placeholder="Select MR types"
                @open="handleOpen"
                @close="handleClose"
            />
        </div>

        <!-- Epic Filter -->
        <div class="flex items-center">
            <div class="relative flex items-center">
                <input
                    :id="'epic-filter'"
                    type="checkbox"
                    class="peer h-4 w-4 cursor-pointer appearance-none rounded border border-neutral-300 dark:border-neutral-800 checked:border-blue-500 dark:checked:border-blue-400 checked:bg-blue-500 dark:checked:bg-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200"
                    :checked="showUserCreatedEpics"
                    @change="handleEpicChange"
                />
                <svg
                    class="pointer-events-none absolute h-4 w-4 text-white opacity-0 peer-checked:opacity-100"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    stroke-width="3"
                >
                    <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                </svg>
            </div>
            <label
                :for="'epic-filter'"
                class="ml-2 block text-base font-medium text-neutral-700 dark:text-neutral-300 cursor-pointer"
            >
                Epics you've created
            </label>
        </div>

        <!-- Issue Filter -->
        <div class="flex items-center">
            <div class="relative flex items-center">
                <input
                    :id="'issue-filter'"
                    type="checkbox"
                    class="peer h-4 w-4 cursor-pointer appearance-none rounded border border-neutral-300 dark:border-neutral-800 checked:border-blue-500 dark:checked:border-blue-400 checked:bg-blue-500 dark:checked:bg-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200"
                    :checked="showUserCreatedIssues"
                    @change="handleIssueChange"
                />
                <svg
                    class="pointer-events-none absolute h-4 w-4 text-white opacity-0 peer-checked:opacity-100"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    stroke-width="3"
                >
                    <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                </svg>
            </div>
            <label
                :for="'issue-filter'"
                class="ml-2 block text-base font-medium text-neutral-700 dark:text-neutral-300 cursor-pointer"
            >
                Issues you've created
            </label>
        </div>

        <!-- Specific Filters -->
        <div class="border-t border-neutral-200 dark:border-neutral-800 pt-6">
            <SpecificFilters
                :epics="epics"
                :issues="issues"
                :merge-requests="mergeRequests"
                @update:filters="handleSpecificFiltersUpdate"
            />
        </div>

        <!-- Node Count Warning -->
        <UserPrompt
            v-if="showNodeCountWarning"
            :is-open="showNodeCountWarning"
            title="Large Graph Warning"
            message="The selected filters will result in more than 2,500 nodes. Rendering may take a while. Do you want to proceed?"
            @confirm="confirmLargeNodeCount"
            @cancel="cancelLargeNodeCount"
        />
    </div>
</template>

<style scoped>
@import "tailwindcss";
/* Custom styles for Multiselect */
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

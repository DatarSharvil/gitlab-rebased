<script setup lang="ts">
import { createPinia } from "pinia";
import { computed, onMounted, ref } from "vue";
import type { Epic, Issue, MergeRequest } from "../../../shared/GitLabNetworkSchema";
import ImpactTitle from "../../ImpactTitle.vue";
import { useDarkModeStore } from "../../stores/darkMode";
import TopLevelFilters, { type UpdateFiltersEvent } from "./filters/TopLevelFilters.vue";
import GLNG from "./GitLabNetworkGraph.vue";
import GLNGLegend from "./GitLabNetworkGraphLegend.vue";
import * as Graph from "./graph";
import { getFilteredData } from "./utils/filterUtils";

interface Props {
    epics: Epic[];
    issues: Issue[];
    mergeRequests: MergeRequest[];
    gitlabYear: string;
}

const props = defineProps<Props>();

const GitLabNetworkGraph = GLNG;
const GitLabNetworkGraphLegend = GLNGLegend;

const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
onMounted(() => {
    darkModeStore.init();

    const handleResize = () => {
        isMobile.value = window.innerWidth < 640;
        if (!isMobile.value) {
            isFiltersVisible.value = true;
        } else {
            isFiltersVisible.value = false;
        }
    };

    window.addEventListener("resize", handleResize);
    handleResize();
});

const selectedMrTypes = ref<string[]>(["Authored"]);
const showUserCreatedEpics = ref(false);
const showUserCreatedIssues = ref(false);
const selectedEpics = ref<string[]>([]);
const selectedIssues = ref<string[]>([]);
const selectedMrs = ref<string[]>([]);
const selectedProjects = ref<string[]>([]);

const isFiltersVisible = ref(false);
const isMobile = ref(window.innerWidth < 640);

const initialGraphData = Graph.computeGraphData({
    epics: props.epics,
    issues: props.issues,
    mergeRequests: props.mergeRequests,
});

// This hash allows us to re-render the graph when the filters change
let hash = `${darkModeStore.isDark ? "dark" : "light"}-${crypto.randomUUID()}`;

const computedGraphData = computed(() => {
    hash = crypto.randomUUID();
    isGraphLoading.value = true;

    const filteredData = getFilteredData(props.epics, props.issues, props.mergeRequests, initialGraphData, {
        selectedMrTypes: selectedMrTypes.value,
        showUserCreatedEpics: showUserCreatedEpics.value,
        showUserCreatedIssues: showUserCreatedIssues.value,
        selectedEpics: selectedEpics.value,
        selectedIssues: selectedIssues.value,
        selectedMrs: selectedMrs.value,
        selectedProjects: selectedProjects.value,
    });

    return Graph.computeGraphData(filteredData);
});

const toggleFilters = () => {
    isFiltersVisible.value = !isFiltersVisible.value;
};

const isGraphLoading = ref(true);

const onGraphReady = () => {
    isGraphLoading.value = false;
};

const handleFilterUpdate = (filters: UpdateFiltersEvent) => {
    selectedMrTypes.value = filters.selectedMrTypes;
    showUserCreatedEpics.value = filters.showUserCreatedEpics;
    showUserCreatedIssues.value = filters.showUserCreatedIssues;
    selectedEpics.value = filters.selectedEpics;
    selectedIssues.value = filters.selectedIssues;
    selectedMrs.value = filters.selectedMrs;
    selectedProjects.value = filters.selectedProjects;
};
</script>

<template>
    <div class="h-screen w-screen">
        <ImpactTitle :year="props.gitlabYear" />
        <GitLabNetworkGraph
            :key="hash"
            :computed-graph-data="computedGraphData"
            :is-dark="darkModeStore.isDark"
            @graph-ready="onGraphReady"
        />
        <GitLabNetworkGraphLegend
            :selected-mr-types="selectedMrTypes"
            :show-user-created-epics="showUserCreatedEpics"
            :show-user-created-issues="showUserCreatedIssues"
        />
        <!-- Loading Overlay -->
        <div
            v-if="isGraphLoading"
            class="absolute inset-0 bg-white/80 dark:bg-neutral-900/80 z-50 flex items-center justify-center"
        >
            <div class="flex flex-col items-center gap-4">
                <div class="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent"></div>
                <div class="text-neutral-700 dark:text-neutral-300">Loading graph...</div>
            </div>
        </div>

        <!-- Filters Toggle Button -->
        <button
            class="fixed top-20 left-4 z-50 bg-white dark:bg-neutral-950 rounded-lg shadow-lg p-2 hover:bg-neutral-50 dark:hover:bg-neutral-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200"
            :class="{ 'rotate-180': isFiltersVisible }"
            @click="toggleFilters"
        >
            <svg
                xmlns="http://www.w3.org/2000/svg"
                class="h-6 w-6 text-neutral-600 dark:text-neutral-300 transition-transform duration-200"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
            >
                <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"
                />
            </svg>
        </button>

        <!-- Filters Panel with transition -->
        <Transition
            enter-active-class="transition-all duration-300 ease-out"
            leave-active-class="transition-all duration-300 ease-in"
            enter-from-class="-translate-x-full opacity-0"
            leave-to-class="-translate-x-full opacity-0"
        >
            <div
                v-show="isFiltersVisible"
                class="fixed top-32 left-4 z-40 bg-white dark:bg-neutral-950 rounded-xl shadow-xl border border-neutral-200 dark:border-neutral-800 p-5 w-[calc(100vw-2rem)] sm:w-96 max-h-[calc(100vh-10rem)] overflow-y-auto"
            >
                <TopLevelFilters
                    :epics="props.epics"
                    :issues="props.issues"
                    :merge-requests="props.mergeRequests"
                    :computed-graph-data="computedGraphData"
                    @update:filters="handleFilterUpdate"
                />
            </div>
        </Transition>
    </div>
</template>

<style scoped>
/* Add smooth transitions for the filters panel */
.filters-enter-active,
.filters-leave-active {
    transition:
        opacity 0.3s ease,
        transform 0.3s ease;
}

.filters-enter-from,
.filters-leave-to {
    opacity: 0;
    transform: translateX(-20px);
}
</style>

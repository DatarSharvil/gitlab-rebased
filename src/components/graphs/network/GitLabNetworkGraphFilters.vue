<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import GLNG from "./GitLabNetworkGraph.vue";
import type {
  Epic,
  Issue,
  MergeRequest,
} from "../../../shared/GitLabNetworkSchema";
import * as Graph from "./graph";
import GLNGLegend from "./GitLabNetworkGraphLegend.vue";
import { useDarkModeStore } from "../../isDarkMode";
import { createPinia } from "pinia";
import TopLevelFilters, { type UpdateFiltersEvent } from "./filters/TopLevelFilters.vue";
import { getFilteredData } from "./utils/filterUtils";

interface Props {
  epics: Epic[];
  issues: Issue[];
  mergeRequests: MergeRequest[];
}

const props = defineProps<Props>();

const GitLabNetworkGraph = GLNG;
const GitLabNetworkGraphLegend = GLNGLegend;

const pinia = createPinia();
const darkModeStore = useDarkModeStore(pinia);
onMounted(() => {
  darkModeStore.init();
});

const selectedMrTypes = ref<string[]>(['Authored']);
const showUserCreatedEpics = ref(false);
const showUserCreatedIssues = ref(false);
const selectedEpics = ref<string[]>([]);
const selectedIssues = ref<string[]>([]);
const selectedMrs = ref<string[]>([]);
const selectedProjects = ref<string[]>([]);

const isFiltersVisible = ref(true);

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

  const filteredData = getFilteredData(
    props.epics,
    props.issues,
    props.mergeRequests,
    initialGraphData,
    {
      selectedMrTypes: selectedMrTypes.value,
      showUserCreatedEpics: showUserCreatedEpics.value,
      showUserCreatedIssues: showUserCreatedIssues.value,
      selectedEpics: selectedEpics.value,
      selectedIssues: selectedIssues.value,
      selectedMrs: selectedMrs.value,
      selectedProjects: selectedProjects.value,
    }
  );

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
  <div class="relative h-full w-full">
    <GitLabNetworkGraph
      :computedGraphData="computedGraphData"
      :key="hash"
      :isDark="darkModeStore.isDark"
      @graph-ready="onGraphReady"
    />
    <GitLabNetworkGraphLegend
      :selectedMrTypes="selectedMrTypes"
      :showUserCreatedEpics="showUserCreatedEpics"
      :showUserCreatedIssues="showUserCreatedIssues"
    />
    <div
      v-if="isGraphLoading"
      class="absolute inset-0 bg-white/80 dark:bg-gray-900/80 z-50 flex items-center justify-center"
    >
      <div class="flex flex-col items-center gap-4">
        <div
          class="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent"
        ></div>
        <div class="text-gray-700 dark:text-gray-300">Loading graph...</div>
      </div>
    </div>
    <!-- Filters Toggle Button -->
    <button
      @click="toggleFilters"
      class="absolute top-4 left-4 z-50 bg-white dark:bg-gray-800 rounded-lg shadow-lg p-2 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors duration-200"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        class="h-6 w-6 text-gray-600 dark:text-gray-300"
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

    <!-- Filters Panel -->
    <div
      v-show="isFiltersVisible"
      class="absolute top-16 left-4 z-40 bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 p-5 w-96 min-h-[75vh] max-h-[calc(90vh-2rem)] overflow-y-auto"
    >
      <TopLevelFilters
        :epics="props.epics"
        :issues="props.issues"
        :mergeRequests="props.mergeRequests"
        :computedGraphData="computedGraphData"
        @update:filters="handleFilterUpdate"
      />
    </div>
  </div>
</template>

<style scoped>
/* Add smooth transitions for the filters panel */
.filters-enter-active,
.filters-leave-active {
  transition: opacity 0.3s ease, transform 0.3s ease;
}

.filters-enter-from,
.filters-leave-to {
  opacity: 0;
  transform: translateX(-20px);
}
</style>

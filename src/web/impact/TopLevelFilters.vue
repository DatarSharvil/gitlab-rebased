<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Multiselect from 'vue-multiselect';
import type { RunCapabilities } from '~/shared/capabilities';
import type { Epic, Issue, MergeRequest } from '~/shared/networkGraphSchema';
import '../styles/multiselect.css';
import { type FilterState, getFilteredData } from './filterUtils';
import * as Graph from './graph';
import SpecificFilters from './SpecificFilters.vue';

interface Props {
  epics: Epic[];
  capabilities: RunCapabilities;
  issues: Issue[];
  mergeRequests: MergeRequest[];
  computedGraphData: Graph.GraphData;
}

const props = defineProps<Props>();
const emit = defineEmits(['update:filters']);

const NODE_COUNT_LIMIT = 2500;

const selectedMrTypes = ref<string[]>(['Authored']);
const showUserCreatedEpics = ref(false);
const showUserCreatedIssues = ref(false);
const selectedEpics = ref<string[]>([]);
const selectedIssues = ref<string[]>([]);
const selectedMrs = ref<string[]>([]);
const selectedProjects = ref<string[]>([]);

const showNodeCountWarning = ref(false);

const pendingChanges = ref<FilterState | null>(null);

const validateFilters = (changes: FilterState) => {
  const filteredData = getFilteredData(
    props.epics,
    props.issues,
    props.mergeRequests,
    props.computedGraphData,
    changes,
  );

  const tempGraphData = Graph.computeGraphData(filteredData);

  if (Object.keys(tempGraphData.nodes).length > NODE_COUNT_LIMIT) {
    showNodeCountWarning.value = true;
    pendingChanges.value = changes;
    return false;
  }
  return true;
};

const updateFilters = (changes: FilterState) => {
  if (validateFilters(changes)) {
    emit('update:filters', changes);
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
    emit('update:filters', pendingChanges.value);
    pendingChanges.value = null;
  }
};

const cancelLargeNodeCount = () => {
  showNodeCountWarning.value = false;
  pendingChanges.value = null;

  selectedMrTypes.value = ['Authored', 'Assigned', 'Reviewed'];
  showUserCreatedEpics.value = false;
  showUserCreatedIssues.value = false;
  selectedEpics.value = [];
  selectedIssues.value = [];
  selectedMrs.value = [];
};
</script>

<template>
  <div class="space-y-6">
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

    <div>
      <label for="mr-type-filter" class="block text-sm font-medium text-neutral-700 dark:text-neutral-300 mb-2">
        MRs you've worked on
      </label>
      <Multiselect
        id="mr-type-filter"
        v-model="selectedMrTypes"
        :options="mrTypes"
        :multiple="true"
        :close-on-select="false"
        placeholder="Select MR types"
      />
    </div>

    <div v-if="capabilities.epics" class="flex items-center">
      <div class="relative flex items-center">
        <input
          :id="'epic-filter'"
          v-model="showUserCreatedEpics"
          type="checkbox"
          class="peer h-4 w-4 cursor-pointer appearance-none rounded border border-neutral-300 dark:border-neutral-800 checked:border-blue-500 dark:checked:border-blue-400 checked:bg-blue-500 dark:checked:bg-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200"
        />
        <svg
          aria-hidden="true"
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

    <div class="flex items-center">
      <div class="relative flex items-center">
        <input
          :id="'issue-filter'"
          v-model="showUserCreatedIssues"
          type="checkbox"
          class="peer h-4 w-4 cursor-pointer appearance-none rounded border border-neutral-300 dark:border-neutral-800 checked:border-blue-500 dark:checked:border-blue-400 checked:bg-blue-500 dark:checked:bg-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200"
        />
        <svg
          aria-hidden="true"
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

    <div class="border-t border-neutral-200 dark:border-neutral-800 pt-6">
      <SpecificFilters
        :epics="epics"
        :issues="issues"
        :merge-requests="mergeRequests"
        :capabilities="capabilities"
        @update:filters="handleSpecificFiltersUpdate"
      />
    </div>

    <Teleport v-if="showNodeCountWarning" to="body">
      <div class="fixed inset-0 z-50 flex items-center justify-center">
        <button
          type="button"
          class="absolute inset-0 bg-black/50"
          aria-label="Cancel"
          @click="cancelLargeNodeCount"
        ></button>

        <div class="relative bg-white dark:bg-neutral-950 rounded-lg shadow-xl max-w-md w-full mx-4 p-6">
          <h3 class="text-lg font-semibold text-neutral-900 dark:text-white mb-2">Large Graph Warning</h3>
          <p class="text-neutral-600 dark:text-neutral-300 mb-6">
            The selected filters will result in more than 2,500 nodes. Rendering may take a while. Do you want to
            proceed?
          </p>
          <div class="flex justify-end gap-3">
            <button
              type="button"
              class="px-4 py-2 text-sm font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors"
              @click="cancelLargeNodeCount"
            >
              Cancel
            </button>
            <button
              type="button"
              class="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
              @click="confirmLargeNodeCount"
            >
              Confirm
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

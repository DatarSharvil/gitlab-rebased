<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Multiselect from 'vue-multiselect';
import type { RunCapabilities } from '~/shared/capabilities';
import type { Epic, Issue, MergeRequest } from '~/shared/networkGraphSchema';
import '../styles/multiselect.css';

interface Props {
  epics: Epic[];
  capabilities: RunCapabilities;
  issues: Issue[];
  mergeRequests: MergeRequest[];
}

interface SelectOption {
  id: string;
  title: string;
}

interface ProjectOption {
  id: string;
  fullPath: string;
}

const props = defineProps<Props>();
const emit = defineEmits(['update:filters']);

const selectedEpicOptions = ref<SelectOption[]>([]);
const selectedIssueOptions = ref<SelectOption[]>([]);
const selectedMrOptions = ref<SelectOption[]>([]);
const selectedProjectOptions = ref<ProjectOption[]>([]);

const epicOptions = computed(() =>
  props.epics.map((epic) => ({
    id: epic.id,
    title: epic.isPrivate ? 'Private Epic' : epic.title,
  })),
);

const issueOptions = computed(() =>
  props.issues.map((issue) => ({
    id: issue.id,
    title: issue.isPrivate ? 'Private Issue' : issue.title,
  })),
);

const mrOptions = computed(() =>
  props.mergeRequests.map((mr) => ({
    id: mr.id,
    title: mr.isPrivate ? 'Private Merge Request' : mr.title,
  })),
);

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

watch(
  [selectedEpicOptions, selectedIssueOptions, selectedMrOptions, selectedProjectOptions],
  () => {
    const selectedEpics = selectedEpicOptions.value.map((option) => option.id);
    const selectedIssues = selectedIssueOptions.value.map((option) => option.id);
    const selectedMrs = selectedMrOptions.value.map((option) => option.id);
    const selectedProjects = selectedProjectOptions.value.map((option) => option.id);

    emit('update:filters', {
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
  <div class="gl-space-y-5">
    <h3 class="gl-text-base gl-leading-20 gl-font-bold gl-text-strong gl-mb-4">Specific Filters</h3>

    <div>
      <label for="project-filter" class="gl-block gl-text-base gl-leading-20 gl-font-semibold gl-text-default gl-mb-3">
        Filter by Projects
      </label>
      <Multiselect
        id="project-filter"
        v-model="selectedProjectOptions"
        :options="projectOptions"
        :multiple="true"
        :close-on-select="false"
        track-by="id"
        label="fullPath"
        placeholder="Select projects"
      />
    </div>

    <div v-if="capabilities.epics">
      <label for="epic-search" class="gl-block gl-text-base gl-leading-20 gl-font-semibold gl-text-default gl-mb-3">
        Search Epics
      </label>
      <Multiselect
        id="epic-search"
        v-model="selectedEpicOptions"
        :options="epicOptions"
        :multiple="true"
        :close-on-select="false"
        track-by="id"
        label="title"
        placeholder="Select epics"
      />
    </div>

    <div>
      <label for="issue-search" class="gl-block gl-text-base gl-leading-20 gl-font-semibold gl-text-default gl-mb-3">
        Search Issues
      </label>
      <Multiselect
        id="issue-search"
        v-model="selectedIssueOptions"
        :options="issueOptions"
        :multiple="true"
        :close-on-select="false"
        track-by="id"
        label="title"
        placeholder="Select issues"
      />
    </div>

    <div>
      <label for="mr-search" class="gl-block gl-text-base gl-leading-20 gl-font-semibold gl-text-default gl-mb-3">
        Search Merge Requests
      </label>
      <Multiselect
        id="mr-search"
        v-model="selectedMrOptions"
        :options="mrOptions"
        :multiple="true"
        :close-on-select="false"
        track-by="id"
        label="title"
        placeholder="Select merge requests"
      />
    </div>
  </div>
</template>

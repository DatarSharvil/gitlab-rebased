<script setup lang="ts">
import { computed } from 'vue';
import RebasedFormSelect from '../components/rebased/RebasedFormSelect.vue';
import RebasedSegmentedControl from '../components/rebased/RebasedSegmentedControl.vue';
import type { ProjectFilterOption } from './projectFilter';
import type { Role } from './useRoleAndProject';

const props = defineProps<{ projectOptions: ProjectFilterOption[] }>();

const role = defineModel<Role>('role', { required: true });
const project = defineModel<string>('project', { required: true });

const ROLES = [
  { value: 'authored', text: 'Authored' },
  { value: 'reviewed', text: 'Reviewed' },
  { value: 'assigned', text: 'Assigned' },
] as const;

const projects = computed(() => props.projectOptions.map(({ value, label }) => ({ value, text: label })));
</script>

<template>
  <RebasedFormSelect
    v-model="project"
    label="Project"
    :options="projects"
    class="gl-min-w-15 gl-max-w-full sm:gl-max-w-48"
  />
  <RebasedSegmentedControl v-model="role" :options="ROLES" look="joined" />
</template>

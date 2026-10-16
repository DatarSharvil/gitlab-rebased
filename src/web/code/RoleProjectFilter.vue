<script setup lang="ts">
import RebasedSegmentedControl from '../components/rebased/RebasedSegmentedControl.vue';
import type { ProjectFilterOption } from './projectFilter';
import type { Role } from './useRoleAndProject';

defineProps<{ projectOptions: ProjectFilterOption[] }>();

const role = defineModel<Role>('role', { required: true });
const project = defineModel<string>('project', { required: true });

const ROLES = [
  { value: 'authored', text: 'Authored' },
  { value: 'reviewed', text: 'Reviewed' },
  { value: 'assigned', text: 'Assigned' },
] as const;
</script>

<template>
  <select
    v-model="project"
    class="gl-bg-strong gl-text-default gl-rounded-lg gl-h-7 gl-px-4 gl-text-base gl-leading-20 gl-min-w-15 gl-max-w-full sm:gl-max-w-48 gl-border-0 focus-visible:gl-focus gl-transition-all gl-duration-medium"
  >
    <option v-for="option in projectOptions" :key="option.value" :value="option.value">
      {{ option.label }}
    </option>
  </select>
  <RebasedSegmentedControl v-model="role" :options="ROLES" look="joined" />
</template>

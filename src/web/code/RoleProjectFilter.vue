<script setup lang="ts">
import SegmentedControl from '../components/SegmentedControl.vue';
import type { ProjectFilterOption } from './projectFilter';
import type { Role } from './useRoleAndProject';

defineProps<{ projectOptions: ProjectFilterOption[] }>();

const role = defineModel<Role>('role', { required: true });
const project = defineModel<string>('project', { required: true });

const ROLES = [
  { value: 'authored', label: 'Authored' },
  { value: 'reviewed', label: 'Reviewed' },
  { value: 'assigned', label: 'Assigned' },
] as const;
</script>

<template>
  <select
    v-model="project"
    class="bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg px-3 py-2 text-sm min-w-[120px] max-w-full sm:max-w-sm border-0 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-neutral-950 transition-all duration-200"
  >
    <option v-for="option in projectOptions" :key="option.value" :value="option.value">
      {{ option.label }}
    </option>
  </select>
  <SegmentedControl v-model="role" :options="ROLES" look="joined" />
</template>

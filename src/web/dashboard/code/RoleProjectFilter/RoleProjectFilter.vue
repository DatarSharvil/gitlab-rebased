<script setup lang="ts" generic="Shown extends string">
import type { FormSelectOption } from '../../../components/RebasedFormSelect/formSelect';
import RebasedFormSelect from '../../../components/RebasedFormSelect/RebasedFormSelect.vue';
import RebasedSegmentedControl from '../../../components/RebasedSegmentedControl/RebasedSegmentedControl.vue';

defineProps<{ roleOptions: readonly FormSelectOption<Shown>[]; projectOptions: readonly FormSelectOption[] }>();

const role = defineModel<Shown>('role', { required: true });
const project = defineModel<string>('project', { required: true });
</script>

<template>
  <RebasedFormSelect
    v-model="project"
    label="Project"
    :options="projectOptions"
    class="gl-min-w-15 gl-max-w-full sm:gl-max-w-48"
  />
  <RebasedSegmentedControl v-model="role" :options="roleOptions" look="joined" />
</template>

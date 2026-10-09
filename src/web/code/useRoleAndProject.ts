import { computed, ref } from 'vue';
import { EVERY_PROJECT, inProject, type ProjectPathRecord, projectFilterOptions } from './projectFilter';

export type Role = 'authored' | 'reviewed' | 'assigned';

export function useRoleAndProject<Record extends ProjectPathRecord>(byRole: () => { [role in Role]: Record[] }) {
  const role = ref<Role>('authored');
  const project = ref<string>(EVERY_PROJECT);

  const inRole = computed(() => byRole()[role.value]);

  return {
    role,
    project,
    projectOptions: computed(() => projectFilterOptions(inRole.value)),
    mergeRequests: computed(() => inProject(inRole.value, project.value)),
  };
}

import { computed, nextTick, useTemplateRef } from 'vue';
import { useChoice } from '../../components/composables/useChoice';

export const usePickedPerson = <Person extends { username: string }>(people: () => Person[]) => {
  const picked = useChoice<string | null>(() => [null, ...people().map(({ username }) => username)], null);
  const person = computed(() => people().find(({ username }) => username === picked.value));
  const panel = useTemplateRef<{ focus(): void }>('person-panel');

  const pick = async (username: string) => {
    picked.value = picked.value === username ? null : username;
    await nextTick();
    panel.value?.focus();
  };

  return { picked, person, pick };
};

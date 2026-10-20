import { type Ref, ref, watch } from 'vue';

export function useChoice<Option>(offered: () => readonly Option[], everything: Option): Ref<Option> {
  const choice = ref(everything) as Ref<Option>;

  watch(offered, (options) => {
    if (!options.includes(choice.value)) choice.value = everything;
  });

  return choice;
}

import { ref } from 'vue';
import { kept, type Remembering } from './kept';

const on = ref(true);

/** Whether sound is on, shared by everything on the page that makes any, so one control turns it all off. */
export const soundSwitch = (storage: () => Remembering = () => localStorage) => {
  const choice = kept('rebased:sound', storage);
  return {
    on,
    /** Reads what the reader last chose. Called once the page is in a browser, where the choice is kept. */
    sync: () => {
      on.value = choice.get() !== 'off';
    },
    toggle: () => {
      on.value = !on.value;
      if (on.value) choice.remove();
      else choice.set('off');
    },
  };
};

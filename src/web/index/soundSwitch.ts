import { ref } from 'vue';
import { kept } from './kept';

const on = ref(true);
const choice = kept('rebased:sound', () => localStorage);

/** Whether sound is on, shared by everything on the page that makes any, so one control turns it all off. */
export const soundSwitch = () => ({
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
});

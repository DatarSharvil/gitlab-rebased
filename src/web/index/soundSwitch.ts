import { ref } from 'vue';
import { soundKept } from './soundKept';

const on = ref(true);

/** Whether sound is on, shared by everything on the page that makes any, so one control turns it all off. */
export const soundSwitch = () => ({
  on,
  /** Reads what the reader last chose. Called once the page is in a browser, where the choice is kept. */
  sync: () => {
    on.value = soundKept().on();
  },
  toggle: () => {
    on.value = !on.value;
    soundKept().keep(on.value);
  },
});

import { watch } from 'vue';
import { controlFor } from './game/input';
import { type RunnerSound, runnerSounds } from './game/runnerSound';
import { soundSwitch } from './soundSwitch';

const sounds = runnerSounds();
const { on, toggle, sync } = soundSwitch();
let yielder: object | undefined;
const slot = () => ({
  wanted: undefined as RunnerSound | undefined,
  playing: undefined as RunnerSound | undefined,
  share: 1,
  by: undefined as object | undefined,
});
const slots = { track: slot(), layer: slot() };
let awake = false;
let listening = 0;
let navigating = false;
let followed = false;
let handingOver: ReturnType<typeof setTimeout> | undefined;
/** Astro's client router unmounts the page it leaves before it mounts the page it opens. */
const HANDOVER = 2000;

const settle = () => {
  if (!awake) return;
  for (const slot of Object.values(slots)) {
    if (slot.playing && slot.playing !== slot.wanted) sounds.stop(slot.playing);
    slot.playing = slot.wanted;
    if (!slot.playing) continue;
    sounds.share(slot.playing, slot.share);
    sounds.play(slot.playing);
  }
};

watch(on, (now) => sounds.mute(!now), { immediate: true });

/** A browser lets no sound through until the reader has pressed something. A press a script made does not count. */
const pressed = (event: Event) => {
  if (!event.isTrusted || navigator.userActivation?.isActive === false) return;
  awake = true;
  sounds.wake();
  settle();
  if (!yielder && event instanceof KeyboardEvent && !event.repeat && controlFor(event) === 'sound') toggle();
};

const follow = () => {
  if (followed) return;
  followed = true;
  document.addEventListener('astro:before-swap', () => {
    navigating = true;
  });
  document.addEventListener('astro:page-load', () => {
    navigating = false;
  });
};

const retire = () => {
  sounds.retire();
  awake = false;
  slots.track.playing = undefined;
  slots.layer.playing = undefined;
};

/** The sound of a page that is not a level: one track under it, one-off sounds over it, and whether it is on. */
export const pageSound = () => {
  const page = {};
  return {
    on,
    toggle,
    /** The track this page stands on, or none. It starts on the reader's first press and changes with a fade. */
    stand: (track: RunnerSound | undefined) => {
      Object.assign(slots.track, { wanted: track, by: page });
      settle();
    },
    /** A second loop over the track, and how much of its volume it plays at, from 0 to 1. */
    over: (layer: RunnerSound | undefined, share = 1) => {
      Object.assign(slots.layer, { wanted: layer, share, by: page });
      settle();
    },
    /** While a game on the page has its own sound control, the M key is that game's to answer. */
    yield: (to: boolean) => {
      yielder = to ? page : undefined;
    },
    play: (sound: RunnerSound, pitch = 1) => {
      if (awake) sounds.play(sound, pitch);
    },
    listen: () => {
      if (listening++ > 0) return;
      follow();
      clearTimeout(handingOver);
      sync();
      awake = navigator.userActivation?.hasBeenActive === true;
      settle();
      addEventListener('pointerdown', pressed, true);
      addEventListener('keydown', pressed, true);
    },
    /** A page takes what it asked for with it. The next page may have asked first, and what it asked for stays. */
    leave: () => {
      for (const held of Object.values(slots)) {
        if (held.by === page) Object.assign(held, { wanted: undefined, share: 1, by: undefined });
      }
      if (yielder === page) yielder = undefined;
      if (--listening > 0) return settle();
      removeEventListener('pointerdown', pressed, true);
      removeEventListener('keydown', pressed, true);
      if (navigating) handingOver = setTimeout(retire, HANDOVER);
      else retire();
    },
  };
};

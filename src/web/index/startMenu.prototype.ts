// PROTOTYPE, not for main. What the three title-menu variants in StartScreen.prototype.vue share:
// the four entries, the arrow-key cursor and the moments. Layout stays in each variant.
import type { Ref } from 'vue';
import { measure } from '../components/measure';

export type MenuKey = 'resume' | 'play' | 'levels' | 'card' | 'dashboard';

export interface MenuItem {
  key: MenuKey;
  label: string;
  hint: string;
}

export const menuOf = (levels: number, visitor: boolean, unlocked: boolean, paused = false): MenuItem[] => {
  const start: MenuItem = paused
    ? { key: 'play', label: 'Restart', hint: 'Back to Boot, the run starts over' }
    : { key: 'play', label: 'Start', hint: `From Boot, all ${levels} levels` };
  const opening: MenuItem[] = paused
    ? [{ key: 'resume', label: 'Continue', hint: 'Back to where you left the runner' }, start]
    : [start];
  if (!unlocked) return opening;
  return [
    ...opening,
    { key: 'levels', label: 'Level select', hint: 'Jump in at any level, the run goes on from there' },
    {
      key: 'card',
      label: visitor ? 'Show the card' : 'Show your card',
      hint: 'Skip the run, straight to the card you can share',
    },
    { key: 'dashboard', label: 'Dashboard', hint: 'The whole year as charts' },
  ];
};

export const finishedKeyOf = (username: string, year: string) => `rebased:finished:${username.toLowerCase()}:${year}`;

export const hasFinished = (key: string): boolean => {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
};

export const markFinished = (key: string): void => {
  try {
    localStorage.setItem(key, '1');
  } catch {}
};

export const forgetFinished = (key: string): void => {
  try {
    localStorage.removeItem(key);
  } catch {}
};

export interface StartHandlers {
  play: () => void;
  card: () => void;
  level: (index: number) => void;
}

export const startActions = (on: StartHandlers) => ({
  play: () => {
    measure('story_start', { from: 'play' });
    on.play();
  },
  card: () => {
    measure('story_start', { from: 'card' });
    on.card();
  },
  level: (index: number) => {
    measure('story_start', { from: index === 0 ? 'play' : 'level' });
    if (index === 0) on.play();
    else on.level(index);
  },
  dashboard: () => measure('dashboard_open', { content_type: 'dashboard' }),
});

const STEP: Record<string, (at: number, last: number) => number> = {
  ArrowDown: (at, last) => (at >= last ? 0 : at + 1),
  ArrowUp: (at, last) => (at <= 0 ? last : at - 1),
  Home: () => 0,
  End: (_, last) => last,
};

const itemsIn = (container: HTMLElement | null | undefined): HTMLElement[] =>
  container ? [...container.querySelectorAll<HTMLElement>('[data-item]')] : [];

export const focusItem = (container: HTMLElement | null | undefined, index: number): void => {
  itemsIn(container)[index]?.focus({ preventScroll: true });
};

export const moveIn = (event: KeyboardEvent, container: HTMLElement | null | undefined, selected: Ref<number>) => {
  const step = STEP[event.key];
  const items = itemsIn(container);
  if (!step || items.length === 0) return;
  event.preventDefault();
  selected.value = step(selected.value, items.length - 1);
  items[selected.value]?.focus();
};

import type { Browser, Tab } from '../authorising/browser';

export interface HeldTab extends Tab {
  /** Every key it is holding something under, so a suite asserts the claim and not a spelling. */
  holding(): string[];
}

export interface HeldBrowser extends Browser {
  readonly tab: HeldTab;
}

export const aTab = (): HeldTab => {
  const held = new Map<string, string>();

  return {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, value) => void held.set(key, value),
    removeItem: (key) => void held.delete(key),
    holding: () => [...held.keys()].sort(),
  };
};

export const aBrowser = (): HeldBrowser => ({ tab: aTab() });

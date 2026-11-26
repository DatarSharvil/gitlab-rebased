import type { Tab } from '../authorising/browser';

export interface HeldTab extends Tab {
  holding(): string[];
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

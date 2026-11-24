export interface Tab {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface Browser {
  readonly tab: Tab;
}

/** `setTimeout` treats a delay past this as zero. */
const LONGEST_TIMER_MS = 2 ** 31 - 1;

/** Reached through a call because this module is imported where there is no document to have either. */
export const browser = (): Browser => ({ tab: sessionStorage });

export const heldIn = (tab: Tab, key: string): unknown => {
  const raw = tab.getItem(key);

  if (raw === null) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
};

export const untilExpiry = (expiresAt: number, now: number = Date.now()): number | undefined => {
  const left = expiresAt - now;

  return left > LONGEST_TIMER_MS ? undefined : Math.max(left, 0);
};

import { type Authorisation, authorisationSchema } from './authorisation';

export interface Tab {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface Browser {
  readonly tab: Tab;
}

/** The gather grant: only the tab that asked for it holds it, and a closed tab takes it along. */
const HELD = 'rebased.authorisation';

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

export const holdsAGrant = (tab: Pick<Tab, 'getItem'>): boolean => tab.getItem(HELD) !== null;

export const holdAuthorisation = (tab: Tab, authorisation: Authorisation): void => {
  tab.setItem(HELD, JSON.stringify(authorisation));
};

export const releaseAuthorisation = (tab: Tab): void => {
  tab.removeItem(HELD);
};

export const authorisationIn = (tab: Tab, now: number = Date.now()): Authorisation | undefined => {
  const read = authorisationSchema.safeParse(heldIn(tab, HELD));

  if (read.success && now < read.data.expiresAt) return read.data;
  releaseAuthorisation(tab);
  return undefined;
};

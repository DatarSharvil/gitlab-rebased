import { type Authorisation, authorisationSchema } from './authorisation';

/** The three methods of `sessionStorage` the service uses. */
export interface Tab {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface Browser {
  readonly tab: Tab;
}

/** Only the tab that signed in holds it, and a closed tab takes it along. */
export const HELD = 'rebased.authorisation';

/** `setTimeout` treats a delay past this as zero. */
const LONGEST_TIMER_MS = 2 ** 31 - 1;

/** Reached through a call because this module is imported where there is no document to have either. */
export const browser = (): Browser => ({ tab: sessionStorage });

/** What the tab holds under a key, as JSON. Unreadable is the same answer as absent. */
export const heldIn = (tab: Tab, key: string): unknown => {
  const raw = tab.getItem(key);

  if (raw === null) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
};

/** How long until the authorisation stops being one, or nothing where that is too far off to wait. */
export const untilExpiry = (expiresAt: number, now: number = Date.now()): number | undefined => {
  const left = expiresAt - now;

  return left > LONGEST_TIMER_MS ? undefined : Math.max(left, 0);
};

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

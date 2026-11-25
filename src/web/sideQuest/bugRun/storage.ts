export type Remembering = Pick<Storage, 'getItem' | 'setItem'>;

export const BEST_KEY = 'rebased:bug-run:best';

export const SEEN_KEY = 'rebased:bug-run:seen-title';

// A browser that blocks storage, or Safari in a private window, throws on reaching it.
export const attempt = <T>(reach: () => T, otherwise: T): T => {
  try {
    return reach();
  } catch {
    return otherwise;
  }
};

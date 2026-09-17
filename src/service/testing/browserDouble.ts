import type { Browser, Jar, Tab } from '../authorising/browser';

export interface HeldJar extends Jar {
  /** Every attribute every write set, in order: what a browser was told, not what it kept. */
  written(): string[];
}

export interface HeldTab extends Tab {
  /** Every key it is holding something under, so a suite asserts the claim and not a spelling. */
  holding(): string[];
}

export interface HeldBrowser extends Browser {
  readonly tab: HeldTab;
  readonly jar: HeldJar;
}

/**
 * A jar that keeps what a browser would and remembers how it was told to. Attributes are not
 * interpreted beyond the one that deletes a cookie — expiry and `Secure` are the browser's to act
 * on, and asserting over what it was told is the point of `written`.
 */
export const aJar = (): HeldJar => {
  const held = new Map<string, string>();
  const written: string[] = [];

  return {
    read: () => [...held].map(([name, value]) => `${name}=${value}`).join('; '),
    write: (cookie) => {
      const [pair, ...attributes] = cookie.split(';');
      const [name, value = ''] = pair.split('=');

      written.push(cookie);
      if (attributes.some((attribute) => /^\s*max-age\s*=\s*0\s*$/i.test(attribute))) {
        held.delete(name.trim());
      } else {
        held.set(name.trim(), value);
      }
    },
    written: () => [...written],
  };
};

export const aTab = (): HeldTab => {
  const held = new Map<string, string>();

  return {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, value) => void held.set(key, value),
    removeItem: (key) => void held.delete(key),
    holding: () => [...held.keys()].sort(),
  };
};

/** Both of them, for a suite about something that reaches both. */
export const aBrowser = (): HeldBrowser => ({ tab: aTab(), jar: aJar() });

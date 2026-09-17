import { z } from 'zod';
import type { Authorisation } from './authorisation';

/**
 * Both halves of `document.cookie`: the header a browser hands over, and one assignment at a time
 * back. Named as an interface so the module can be exercised where there is no document.
 */
export interface Jar {
  read(): string;
  write(cookie: string): void;
}

/** The three methods of `sessionStorage` the service uses. */
export interface Tab {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * The two places a browser keeps something, which differ in who else sees it. A request in flight
 * goes in the tab, because the verifier proving it is a secret with no reason to travel; the
 * authorisation goes in the jar, because a server cannot choose what to render without it.
 */
export interface Browser {
  readonly tab: Tab;
  readonly jar: Jar;
}

/**
 * The cookie the authorisation travels in. A cookie rather than `sessionStorage` because it is the
 * only thing a browser sends on a plain navigation, and which projection of a report to render is
 * chosen before the page exists. It carries the token and nothing else: a cookie saying whose it is
 * would be a cookie anyone can forge, and the answer it forged is somebody's private figures. What
 * the instance says the token belongs to is the only answer to that.
 */
export const AUTHORISATION = 'rebased_authorisation';

/** Read back rather than trusted: this is a cookie anyone with the console open can write. */
const authorisationSchema = z.object({
  accessToken: z.string().min(1),
  expiresAt: z.number(),
});

const SECONDS = 1000;

/**
 * `setTimeout` treats a delay past this as zero, so a lifetime longer than one is left to the read
 * rather than signing a viewer out at the moment they signed in.
 */
const LONGEST_TIMER_MS = 2 ** 31 - 1;

/** Reached through a call because this module is imported where there is no document to have either. */
export const browser = (): Browser => ({
  tab: sessionStorage,
  jar: {
    read: () => document.cookie,
    write: (cookie) => {
      // The Cookie Store API biome prefers is in neither Safari nor Firefox.
      // biome-ignore lint/suspicious/noDocumentCookie: unavailable in two of the three engines
      document.cookie = cookie;
    },
  },
});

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

/**
 * Written with the lifetime the instance issued, so the browser drops it the moment it stops being
 * a credential. `Secure` only where the page is: a browser discards a secure cookie set over
 * plain HTTP, which is every run on a machine without a certificate.
 */
const attributes = (maxAge: number, secure: boolean): string =>
  ['Path=/', 'SameSite=Lax', `Max-Age=${maxAge}`, ...(secure ? ['Secure'] : [])].join('; ');

const overHttps = (): boolean => globalThis.location?.protocol === 'https:';

export const holdAuthorisation = (
  jar: Jar,
  authorisation: Authorisation,
  now: number = Date.now(),
  secure: boolean = overHttps(),
): void => {
  const left = Math.max(Math.floor((authorisation.expiresAt - now) / SECONDS), 0);
  const held = left === 0 ? '' : encodeURIComponent(JSON.stringify(authorisation));

  jar.write(`${AUTHORISATION}=${held}; ${attributes(left, secure)}`);
};

export const releaseAuthorisation = (jar: Jar, secure: boolean = overHttps()): void => {
  jar.write(`${AUTHORISATION}=; ${attributes(0, secure)}`);
};

const asJson = (held: string): unknown => {
  try {
    return JSON.parse(held);
  } catch {
    return undefined;
  }
};

const decoded = (held: string): string => {
  // `decodeURIComponent` throws on a malformed escape, which a forged cookie is free to carry.
  try {
    return decodeURIComponent(held);
  } catch {
    return held;
  }
};

/** Written encoded, and handed over decoded by some readers, so both spellings are the same value. */
const heldValue = (held: string): unknown => asJson(held) ?? asJson(decoded(held));

/** A browser sends every cookie for the path at once, and nothing says which one is first. */
const cookieIn = (cookies: string): unknown => {
  const found = cookies
    .split(';')
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${AUTHORISATION}=`));

  return found === undefined ? undefined : heldValue(found.slice(AUTHORISATION.length + 1));
};

/**
 * The authorisation a request arrived holding, and the instance would still answer for. The header
 * a browser sends and `document.cookie` are one format, so this is the one reading of the cookie —
 * a server choosing a projection off a second one would be choosing off a second answer.
 */
export const authorisationSent = (cookies: string | undefined, now: number = Date.now()): Authorisation | undefined => {
  const read = authorisationSchema.safeParse(cookieIn(cookies ?? ''));

  return read.success && now < read.data.expiresAt ? read.data : undefined;
};

/**
 * The same, in the browser holding it. One the instance will not answer for — expired, or never
 * readable — is released here rather than left: the page is open, and a read is the only moment
 * there is to drop a credential nothing can use.
 */
export const authorisationIn = (jar: Jar, now: number = Date.now()): Authorisation | undefined => {
  const held = authorisationSent(jar.read(), now);

  if (held === undefined) releaseAuthorisation(jar);
  return held;
};

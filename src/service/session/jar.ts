/** A cookie is the only thing a browser sends on a plain navigation. */
export const SESSION = 'rebased_session';

const attributes = (maxAge: number): string =>
  ['Path=/', 'HttpOnly', 'SameSite=Lax', 'Secure', `Max-Age=${maxAge}`].join('; ');

export const sessionCookie = (reference: string, lastsSeconds: number): string =>
  `${SESSION}=${reference}; ${attributes(lastsSeconds)}`;

export const endedCookie = (): string => `${SESSION}=; ${attributes(0)}`;

/** Written by a page before sessions, with the credential itself in it. */
export const LEGACY = 'rebased_authorisation';

export const legacyEndedCookie = (): string => `${LEGACY}=; Path=/; SameSite=Lax; Max-Age=0`;

/** A browser sends every cookie for the path at once, and nothing says which one is first. */
const valueSent = (headers: Headers, name: string): string | undefined => {
  const found = (headers.get('cookie') ?? '')
    .split(';')
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${name}=`));
  const value = found?.slice(name.length + 1);

  return value === '' ? undefined : value;
};

export const referenceSent = (headers: Headers): string | undefined => valueSent(headers, SESSION);

export const carriesLegacy = (headers: Headers): boolean => valueSent(headers, LEGACY) !== undefined;

const decoded = (value: string): string => {
  // `decodeURIComponent` throws on a malformed escape, which a forged cookie is free to carry.
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

/** What the old cookie holds, as JSON, or nothing where it is absent or unreadable. */
export const legacySent = (headers: Headers): unknown => {
  const value = valueSent(headers, LEGACY);

  if (value === undefined) return undefined;
  try {
    return JSON.parse(decoded(value));
  } catch {
    return null;
  }
};

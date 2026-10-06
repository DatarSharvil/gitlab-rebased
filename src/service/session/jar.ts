/** `HttpOnly`, so no script on the page, the tags included, can read the reference. */
export const SESSION = 'rebased_session';

const attributes = (maxAge: number): string =>
  ['Path=/', 'HttpOnly', 'SameSite=Lax', 'Secure', `Max-Age=${maxAge}`].join('; ');

export const sessionCookie = (reference: string, lastsSeconds: number): string =>
  `${SESSION}=${reference}; ${attributes(lastsSeconds)}`;

export const endedCookie = (): string => `${SESSION}=; ${attributes(0)}`;

/** A browser sends every cookie for the path at once, and nothing says which one is first. */
export const referenceSent = (headers: Headers): string | undefined => {
  const found = (headers.get('cookie') ?? '')
    .split(';')
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${SESSION}=`));
  const value = found?.slice(SESSION.length + 1);

  return value === '' ? undefined : value;
};

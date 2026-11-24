import { usernameKey } from '~/shared/usernames';

const GATE_PASSWORD = 'REBASED_GATE_PASSWORD';

const OPERATORS = 'REBASED_OPERATORS';

const LISTED = /[\s,]+/;

export const COOKIE_NAME = 'rebased_gate';

export const PASSWORD_FIELD = 'password';

const A_FORTNIGHT = 60 * 60 * 24 * 14;

export const SHORTEST_PASSWORD = 24;

export type GateSet = { readonly password: string } | { readonly refused: string } | undefined;

export const operatorsIn = (env: Record<string, string | undefined>): ReadonlySet<string> =>
  new Set(
    (env[OPERATORS] ?? '')
      .split(LISTED)
      .filter((one) => one !== '')
      .map(usernameKey),
  );

export const gateSet = (env: Record<string, string | undefined> = process.env): GateSet => {
  const given = env[GATE_PASSWORD]?.trim();

  if (given === undefined || given === '' || operatorsIn(env).size === 0) return undefined;
  if (given.length < SHORTEST_PASSWORD) {
    return {
      refused: `${GATE_PASSWORD} is ${given.length} characters and nothing here throttles a guess at it, so fewer than ${SHORTEST_PASSWORD} is not a gate. Generate one: openssl rand -base64 24`,
    };
  }

  return { password: given };
};

export const passwordHeld = (env: Record<string, string | undefined> = process.env): string | undefined => {
  const set = gateSet(env);

  return set !== undefined && 'password' in set ? set.password : undefined;
};

const digestOf = async (password: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${COOKIE_NAME}:${password}`));

  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
};

const indistinguishable = (one: string, other: string): boolean => {
  if (one.length !== other.length) return false;

  let differing = 0;

  for (let at = 0; at < one.length; at += 1) differing |= one.charCodeAt(at) ^ other.charCodeAt(at);

  return differing === 0;
};

const held = (request: Request): string | undefined => {
  const sent = request.headers.get('cookie');

  if (sent === null) return undefined;

  const found = sent
    .split(';')
    .map((one) => one.trim())
    .find((one) => one.startsWith(`${COOKIE_NAME}=`));

  return found === undefined ? undefined : found.slice(COOKIE_NAME.length + 1);
};

export const admits = async (password: string, given: string): Promise<boolean> =>
  indistinguishable(await digestOf(password), await digestOf(given));

export const unlocked = async (request: Request, password: string): Promise<boolean> => {
  const presented = held(request);

  return presented !== undefined && indistinguishable(presented, await digestOf(password));
};

export const unlockedCookie = async (password: string, path: string): Promise<string> =>
  [
    `${COOKIE_NAME}=${await digestOf(password)}`,
    `Path=${path}`,
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${A_FORTNIGHT}`,
    'Secure',
  ].join('; ');

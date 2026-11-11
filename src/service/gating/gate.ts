import { UNLOCK_PATH } from '~/shared/gating';

export { PASSWORD_FIELD } from '~/shared/gating';

const GATE_PASSWORD = 'REBASED_GATE_PASSWORD';

export const COOKIE_NAME = 'rebased_gate';

export const HEALTH_PATH = '/up';

export const LIVENESS_PATH = '/live';

export const RETURN_FIELD = 'to';

const A_FORTNIGHT = 60 * 60 * 24 * 14;

export const SHORTEST_PASSWORD = 24;

export type GateSet = { readonly password: string } | { readonly refused: string } | undefined;

export const gateSet = (env: Record<string, string | undefined> = process.env): GateSet => {
  const given = env[GATE_PASSWORD]?.trim();

  if (given === undefined || given === '') return undefined;
  if (given.length < SHORTEST_PASSWORD) {
    return {
      refused: `${GATE_PASSWORD} is ${given.length} characters and nothing here throttles a guess at it, so fewer than ${SHORTEST_PASSWORD} is not a gate. Generate one: openssl rand -base64 24`,
    };
  }

  return { password: given };
};

export const passwordHeld = (env: Record<string, string | undefined> = process.env): string | undefined => {
  const set = gateSet(env);

  if (set !== undefined && 'refused' in set) throw new Error(set.refused);
  return set?.password;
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

export const unlockedCookie = async (password: string): Promise<string> =>
  [
    `${COOKIE_NAME}=${await digestOf(password)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${A_FORTNIGHT}`,
    'Secure',
  ].join('; ');

export type Passage = 'through' | 'unauthorised' | { readonly unlockAt: string };

export const passageFor = async (
  request: Request,
  url: URL,
  env: Record<string, string | undefined> = process.env,
): Promise<Passage> => {
  const password = passwordHeld(env);

  if (password === undefined || [UNLOCK_PATH, HEALTH_PATH, LIVENESS_PATH].includes(url.pathname)) return 'through';
  if (await unlocked(request, password)) return 'through';
  if (request.method !== 'GET') return 'unauthorised';

  const asked = new URLSearchParams({ [RETURN_FIELD]: `${url.pathname}${url.search}` });

  return { unlockAt: `${UNLOCK_PATH}?${asked}` };
};

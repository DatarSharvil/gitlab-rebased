import { z } from 'zod';
import { type GitLabTransport, httpTransport } from '~/cli/client';
import { aPause, type Pause, requestsPerMinute } from '~/cli/rate_limit';
import { instanceIn } from '../authorising/registration';
import { log } from '../logging/serviceLog';

const TOKEN = 'REBASED_SERVICE_ACCOUNT_TOKEN';

const PER_MINUTE = 'REBASED_REQUESTS_PER_MINUTE';

const SELF = '/api/v4/personal_access_tokens/self';

/** GitLab.com times out listing them unfiltered, and Guest is the lowest level it filters on. */
const ASSOCIATIONS = `${SELF}/associations?per_page=1&min_access_level=10`;

const ROTATE = `${SELF}/rotate`;

const ASK_WITHIN_MS = 10_000;

/** GitLab answers a token it does not know, or no longer honours, with one of these. */
const REFUSING = new Set([401, 403]);

const DAY_MS = 86_400_000;

const WARN_WITHIN_MS = 14 * DAY_MS;

export type Withheld =
  | 'no token'
  | 'no instance'
  | 'refused'
  | 'unanswered'
  | 'member of a project'
  | 'member of a group';

export type ServiceAccount =
  | {
      readonly transport: GitLabTransport;
      readonly pause: Pause;
      readonly instanceUrl: string;
      /** The day GitLab stops answering for the token, as it names it, or `null` for never. */
      readonly expiresAt: string | null;
    }
  | { readonly withheld: Withheld; readonly detail?: string };

const selfSchema = z.object({ expires_at: z.iso.date().nullable() });

const associationsSchema = z.object({ groups: z.array(z.unknown()), projects: z.array(z.unknown()) });

class Refused extends Error {}

class Unanswered extends Error {}

const ASKED_ABOUT = { [SELF]: 'the token check', [ASSOCIATIONS]: 'the membership check' };

const instanceOrNone = (env: Record<string, string | undefined>): string | undefined => {
  try {
    return instanceIn(env);
  } catch {
    return undefined;
  }
};

export const serviceAccountIn = async (
  env: Record<string, string | undefined> = process.env,
  send: typeof fetch = fetch,
): Promise<ServiceAccount> => {
  const token = env[TOKEN]?.trim();
  const instanceUrl = instanceOrNone(env);

  if (!token) return { withheld: 'no token' };
  if (instanceUrl === undefined) return { withheld: 'no instance' };

  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), ASK_WITHIN_MS);
  const ask = async <T>(path: keyof typeof ASKED_ABOUT, schema: z.ZodType<T>): Promise<T> => {
    const what = ASKED_ABOUT[path];
    const unanswered = (otherwise: string): Unanswered =>
      new Unanswered(deadline.signal.aborted ? `no answer within ${ASK_WITHIN_MS / 1000} s to ${what}` : otherwise);
    const answer = await send(`${instanceUrl}${path}`, {
      headers: { 'PRIVATE-TOKEN': token },
      signal: deadline.signal,
    }).catch(() => {
      throw unanswered('no connection to the instance');
    });

    if (REFUSING.has(answer.status)) throw new Refused();
    if (!answer.ok) throw new Unanswered(`GitLab answered ${answer.status} to ${what}`);
    const unread = `an answer to ${what} it could not read`;
    const read = schema.safeParse(
      await answer.json().catch(() => {
        throw unanswered(unread);
      }),
    );

    if (!read.success) throw new Unanswered(unread);
    return read.data;
  };

  try {
    const self = await ask(SELF, selfSchema);
    const associations = await ask(ASSOCIATIONS, associationsSchema);

    if (associations.groups.length > 0) return { withheld: 'member of a group' };
    if (associations.projects.length > 0) return { withheld: 'member of a project' };
    return {
      transport: httpTransport(token, instanceUrl),
      pause: aPause({ perMinute: requestsPerMinute(env[PER_MINUTE]) }),
      instanceUrl,
      expiresAt: self.expires_at,
    };
  } catch (cause) {
    if (cause instanceof Refused) return { withheld: 'refused' };
    return { withheld: 'unanswered', detail: cause instanceof Unanswered ? cause.message : undefined };
  } finally {
    clearTimeout(timer);
  }
};

let asked: Promise<ServiceAccount> | undefined;

export const theServiceAccount = (): Promise<ServiceAccount> =>
  (asked ??= serviceAccountIn().then((account) => {
    if ('withheld' in account && account.withheld === 'unanswered') asked = undefined;
    return account;
  }));

let watching: NodeJS.Timeout | undefined;

export const warnBeforeExpiry = (account: ServiceAccount): void => {
  clearInterval(watching);
  if (!('transport' in account) || account.expiresAt === null) return;

  const expiresAt = Date.parse(account.expiresAt);
  const warnIfDue = (): boolean => {
    const left = expiresAt - Date.now();

    if (left >= WARN_WITHIN_MS) return false;
    log.write('Service account token expiring', { days_left: Math.floor(left / DAY_MS) });
    return true;
  };

  if (warnIfDue()) return;

  watching = setInterval(() => warnIfDue() && clearInterval(watching), DAY_MS);
  watching.unref();
};

export interface Terminal {
  write(text: string): void;
  close(): void;
}

const rotationSchema = z.object({ token: z.string().min(1) });

const dayIn = (days: number, now: number): string => new Date(now + days * DAY_MS).toISOString().slice(0, 10);

/** GitLab revokes the token a rotation was asked with at once, so the one it answers with is all there is. */
export const rotateToken = async (
  days: number,
  openTerminal: () => Terminal,
  env: Record<string, string | undefined> = process.env,
  send: typeof fetch = fetch,
  now: number = Date.now(),
): Promise<void> => {
  const token = env[TOKEN]?.trim();
  const instanceUrl = instanceIn(env);

  if (!token) throw new Error(`Set ${TOKEN} to the token to rotate`);
  if (instanceUrl === undefined) throw new Error('Set REBASED_INSTANCE_URL to the instance the token is on');

  let terminal: Terminal;
  try {
    terminal = openTerminal();
  } catch (cause) {
    throw new Error('There is no terminal to print the new token to: run this in one, not in a pipe or a job', {
      cause,
    });
  }

  try {
    // No deadline: a request abandoned after the instance rotated would lose the only token there is.
    const answer = await send(`${instanceUrl}${ROTATE}`, {
      method: 'POST',
      headers: { 'PRIVATE-TOKEN': token, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ expires_at: dayIn(days, now) }).toString(),
    }).catch((cause: unknown) => {
      throw new Error('GitLab could not be asked to rotate the token', { cause });
    });

    if (answer.status === 403) throw new Error('GitLab answered 403 to rotating the token: it lacks self_rotate');
    if (!answer.ok) throw new Error(`GitLab answered ${answer.status} to rotating the token`);

    const rotated = rotationSchema.safeParse(await answer.json().catch(() => undefined));

    if (!rotated.success) {
      throw new Error('GitLab rotated the token and sent back no readable new one: the old one no longer answers');
    }
    terminal.write(`${rotated.data.token}\n`);
  } finally {
    terminal.close();
  }
};

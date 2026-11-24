import { z } from 'zod';
import { presenting, type SignInGrant, type Viewer } from './authorisation';

export const SESSION_PATH = '/session';

/** A lifetime left rather than an instant, the service's clock not being this browser's. */
export interface Seated {
  readonly viewer: Viewer;
  readonly expiresIn: number;
}

const seatedSchema = z.object({
  viewer: z.object({
    id: z.number(),
    username: z.string(),
    name: z.string(),
    avatarUrl: z.string().nullable(),
    webUrl: z.string().nullable(),
    joinedAt: z.string(),
  }),
  expiresIn: z.number(),
});

const seated = async (answer: Response): Promise<Seated> => {
  const read = seatedSchema.safeParse(await answer.json().catch(() => undefined));

  if (!answer.ok || !read.success) throw new Error(`The service answered ${answer.status} to signing in`);
  return read.data;
};

export const openSession = async (grant: SignInGrant, send: typeof fetch = fetch): Promise<Seated> =>
  seated(await send(SESSION_PATH, { method: 'POST', headers: presenting(grant) }));

export const sessionHeld = async (send: typeof fetch = fetch): Promise<Seated | undefined> => {
  try {
    const answer = await send(SESSION_PATH, { cache: 'no-store' });

    return answer.status === 200 ? await seated(answer) : undefined;
  } catch {
    return undefined;
  }
};

/** `keepalive`, because a browser drops an ordinary request in flight when it navigates. */
export const endSession = async (send: typeof fetch = fetch): Promise<void> => {
  await send(SESSION_PATH, { method: 'DELETE', keepalive: true }).catch(() => undefined);
};

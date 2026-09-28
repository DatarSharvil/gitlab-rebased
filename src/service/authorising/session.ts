import { z } from 'zod';
import { type Credential, presenting, type Viewer } from './authorisation';

export const SESSION_PATH = '/session';

/** A lifetime left rather than an instant, the service's clock not being this browser's. */
export interface Seated {
  readonly viewer: Viewer;
  readonly expiresIn: number;
}

export type Held = Seated | 'nobody' | 'unanswered';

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

export const openSession = async (authorisation: Credential, send: typeof fetch = fetch): Promise<Seated> =>
  seated(await send(SESSION_PATH, { method: 'POST', headers: presenting(authorisation) }));

export const sessionHeld = async (send: typeof fetch = fetch): Promise<Held> => {
  try {
    const answer = await send(SESSION_PATH, { cache: 'no-store' });

    if (answer.status === 204) return 'nobody';
    return answer.status === 200 ? await seated(answer) : 'unanswered';
  } catch {
    return 'unanswered';
  }
};

/** `keepalive`, because a browser drops an ordinary request in flight when it navigates. */
export const endSession = async (send: typeof fetch = fetch): Promise<void> => {
  await send(SESSION_PATH, { method: 'DELETE', keepalive: true }).catch(() => undefined);
};

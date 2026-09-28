import { describe, expect, it } from 'vitest';
import { endSession, openSession, SESSION_PATH, sessionHeld } from './session';

const NOW = Date.parse('2027-01-02T03:04:05.000Z');

const SEATED = {
  viewer: {
    id: 42,
    username: 'rebased-reviewer',
    name: 'A Reviewer',
    avatarUrl: null,
    webUrl: null,
    joinedAt: '2019-03-04T05:06:07.000Z',
  },
  expiresIn: 7200,
};

interface Asked {
  readonly url: string;
  readonly init: RequestInit;
}

const theService = (answer: () => Response): { asked: Asked[]; send: typeof fetch } => {
  const asked: Asked[] = [];

  return {
    asked,
    send: async (input, init = {}) => {
      asked.push({ url: String(input), init });
      return answer();
    },
  };
};

describe('a session opened with the service', () => {
  it('presents the credential as a bearer, with the lifetime left of it rather than the instant', async () => {
    const service = theService(() => Response.json(SEATED));

    const seated = await openSession({ accessToken: 'an-access-token', expiresAt: NOW + 300_500 }, service.send, NOW);
    const [{ url, init }] = service.asked;

    expect(url).toBe(SESSION_PATH);
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer an-access-token');
    expect(JSON.parse(String(init.body))).toEqual({ expiresIn: 300.5 });
    expect(seated).toEqual(SEATED);
  });

  it('fails where the service refused it, rather than signing in as nobody', async () => {
    const service = theService(() => Response.json({ refused: 'no' }, { status: 401 }));

    await expect(openSession({ accessToken: 'a-token', expiresAt: NOW + 1000 }, service.send, NOW)).rejects.toThrow(
      '401',
    );
  });
});

describe('the session the service holds', () => {
  it('is who it answers for, and until when', async () => {
    expect(await sessionHeld(theService(() => Response.json(SEATED)).send)).toEqual(SEATED);
  });

  it('is nobody’s where the service answers that it holds none', async () => {
    expect(await sessionHeld(theService(() => new Response(null, { status: 204 })).send)).toBe('nobody');
  });

  it.each([
    ['could not ask the instance about the one it holds', theService(() => new Response(null, { status: 503 })).send],
    ['cannot be reached', (() => Promise.reject(new Error('offline'))) as typeof fetch],
  ])('is not known where the service %s, which is not the same as none', async (_case, send) => {
    expect(await sessionHeld(send)).toBe('unanswered');
  });
});

describe('a session ended', () => {
  it('is asked of the service in a request that outlives the page', async () => {
    const service = theService(() => new Response(null, { status: 204 }));

    await endSession(service.send);

    expect(service.asked).toEqual([{ url: SESSION_PATH, init: { method: 'DELETE', keepalive: true } }]);
  });

  it('does not fail where the service cannot be reached', async () => {
    await expect(endSession(() => Promise.reject(new Error('offline')))).resolves.toBeUndefined();
  });
});

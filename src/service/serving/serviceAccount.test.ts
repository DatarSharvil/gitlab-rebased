import { describe, expect, it, vi } from 'vitest';
import { failureOf } from '../logging/serviceLog';
import {
  A_SERVICE_ACCOUNT_TOKEN,
  instanceHolding,
  ROTATED_TOKEN,
  THE_INSTANCE_URL,
} from '../testing/serviceAccountDouble';
import { rotateToken, serviceAccountIn, type Terminal } from './serviceAccount';

const DEPLOYED = {
  REBASED_INSTANCE_URL: THE_INSTANCE_URL,
  REBASED_SERVICE_ACCOUNT_TOKEN: A_SERVICE_ACCOUNT_TOKEN,
};

describe('the service account the service gathers with', () => {
  it('hands out a transport and its pause for a token that is a member of nothing', async () => {
    const account = await serviceAccountIn(DEPLOYED, instanceHolding().send);

    expect(account).toEqual({
      transport: expect.anything(),
      pause: expect.anything(),
      instanceUrl: THE_INSTANCE_URL,
      expiresAt: '2027-12-31',
    });
  });

  it.each([
    ['is a member of a project', DEPLOYED, instanceHolding({ projects: 1 }).send, 'member of a project'],
    ['is a member of a group', DEPLOYED, instanceHolding({ groups: 1 }).send, 'member of a group'],
    ['is unset', { REBASED_INSTANCE_URL: THE_INSTANCE_URL }, instanceHolding().send, 'no token'],
    [
      'is refused',
      { ...DEPLOYED, REBASED_SERVICE_ACCOUNT_TOKEN: 'a-revoked-token' },
      instanceHolding().send,
      'refused',
    ],
    ['names no instance', { REBASED_SERVICE_ACCOUNT_TOKEN: A_SERVICE_ACCOUNT_TOKEN }, instanceHolding().send, 'no instance'], // biome-ignore format: one case a line
  ])('is withheld where the token %s', async (_case, env, send, withheld) => {
    expect(await serviceAccountIn(env, send)).toEqual({ withheld });
  });

  const failingAt = (path: string, answer: () => Promise<Response>): typeof fetch => {
    const { send } = instanceHolding();

    return async (input, init) => (new URL(String(input)).pathname.endsWith(path) ? answer() : send(input, init));
  };

  it.each([
    ['cannot be reached', () => Promise.reject(new TypeError('fetch failed')), 'no connection to the instance'],
    ['answers 500 to the token check', failingAt('/self', async () => new Response(null, { status: 500 })), 'GitLab answered 500 to the token check'], // biome-ignore format: one case a line
    ['answers 500 to the membership check', failingAt('/associations', async () => new Response(null, { status: 500 })), 'GitLab answered 500 to the membership check'], // biome-ignore format: one case a line
    ['names the token\'s expiry as no day', instanceHolding({ expiresAt: 'soon' }).send, 'an answer to the token check it could not read'], // biome-ignore format: one case a line
  ])('is withheld as unanswered where the instance %s, saying so', async (_case, send, detail) => {
    expect(await serviceAccountIn(DEPLOYED, send)).toEqual({ withheld: 'unanswered', detail });
  });

  it('is withheld as unanswered where the instance says nothing within 10 seconds, saying so', async () => {
    vi.useFakeTimers();
    const asking = serviceAccountIn(DEPLOYED, (_input, init) => new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason)))); // biome-ignore format: one send a line

    await vi.advanceTimersByTimeAsync(10_000);
    vi.useRealTimers();
    expect(await asking).toEqual({ withheld: 'unanswered', detail: 'no answer within 10 s to the token check' });
  });

  it('is withheld as unanswered where the 10 seconds run out in the middle of an answer, saying so', async () => {
    vi.useFakeTimers();
    const asking = serviceAccountIn(DEPLOYED, async (_input, init) => {
      const body = new ReadableStream({
        start: (stream) => init?.signal?.addEventListener('abort', () => stream.error(init.signal?.reason)),
      });

      return new Response(body, { status: 200 });
    });

    await vi.advanceTimersByTimeAsync(10_000);
    vi.useRealTimers();
    expect(await asking).toEqual({ withheld: 'unanswered', detail: 'no answer within 10 s to the token check' });
  });
});

describe('rotating the service account token', () => {
  const NOW = Date.parse('2027-06-01T12:00:00Z');

  const aTerminal = () => {
    const printed: string[] = [];

    return { printed, opening: (): Terminal => ({ write: (text) => printed.push(text), close: () => undefined }) };
  };

  it('asks for as many days as it was told, and prints the new token to the terminal alone', async () => {
    const written = vi.spyOn(process.stdout, 'write');
    const terminal = aTerminal();
    const instance = instanceHolding();

    await rotateToken(90, terminal.opening, DEPLOYED, instance.send, NOW);

    expect(instance.asked).toEqual([
      { url: `${THE_INSTANCE_URL}/api/v4/personal_access_tokens/self/rotate`, method: 'POST', body: 'expires_at=2027-08-30' }, // biome-ignore format: one case a line
    ]);
    expect(terminal.printed).toEqual([`${ROTATED_TOKEN}\n`]);
    expect(written).not.toHaveBeenCalled();
    written.mockRestore();
  });

  it('rotates nothing where there is no terminal to print the new token to, so the old one still answers', async () => {
    const instance = instanceHolding();
    const noTerminal = (): Terminal => {
      throw new Error("ENXIO: no such device or address, open '/dev/tty'");
    };

    await expect(rotateToken(90, noTerminal, DEPLOYED, instance.send, NOW)).rejects.toThrow('terminal');
    expect(instance.asked).toEqual([]);
  });

  it.each([
    ['will not let it rotate itself', async () => Response.json({}, { status: 403 })],
    ['sends back a new token it cannot read', async () => Response.json({ token: { value: ROTATED_TOKEN } })],
    ['cannot be reached', () => Promise.reject(new TypeError('fetch failed'))],
  ])('fails naming neither token where the instance %s', async (_case, send) => {
    const terminal = aTerminal();
    const failure = await rotateToken(90, terminal.opening, DEPLOYED, send, NOW).catch((cause: unknown) => cause);

    expect(failure).toBeInstanceOf(Error);
    expect(JSON.stringify(failureOf(failure))).not.toMatch(new RegExp(`${A_SERVICE_ACCOUNT_TOKEN}|${ROTATED_TOKEN}`));
    expect(terminal.printed).toEqual([]);
  });
});

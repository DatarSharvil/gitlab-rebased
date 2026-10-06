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
  it('hands out a transport for a token that is a member of nothing', async () => {
    const account = await serviceAccountIn(DEPLOYED, instanceHolding().send);

    expect(account).toEqual({ transport: expect.anything(), instanceUrl: THE_INSTANCE_URL, expiresAt: '2027-12-31' });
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
    ['meets an instance that does not answer', DEPLOYED, () => Promise.reject(new TypeError('fetch failed')), 'unanswered'], // biome-ignore format: one case a line
    ['expires on no day GitLab would name', DEPLOYED, instanceHolding({ expiresAt: 'soon' }).send, 'unanswered'],
  ])('is withheld where the token %s', async (_case, env, send, withheld) => {
    expect(await serviceAccountIn(env, send)).toEqual({ withheld });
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

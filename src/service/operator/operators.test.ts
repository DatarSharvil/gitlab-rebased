import { beforeEach, describe, expect, it } from 'vitest';
import { instanceHealth } from '../logging/health';
import { aRationing } from '../serving/rationing';
import { SESSION } from '../session/jar';
import { A_USER, anInstance, type Instance, THE_INSTANCE, tokenInfoAsked } from '../testing/authorisationDouble';
import { aStore } from '../testing/memoryStore';
import { writtenLines } from '../testing/stdout';
import { operatorOf } from './operators';

const NOW = Date.parse('2027-01-02T03:04:05.000Z');

beforeEach(() => {
  writtenLines();
});

const signedIn = async (operators: string | undefined, instance: Instance = anInstance()) => {
  const store = aStore();
  const reference = await store.open({ accessToken: 'an-access-token', expiresAt: NOW + 3_600_000 });
  const operator = operatorOf(
    {
      application: THE_INSTANCE,
      sessions: store,
      send: instance.send,
      now: NOW,
      rationing: aRationing(() => NOW),
      health: instanceHealth(),
    },
    { REBASED_OPERATORS: operators },
  );
  const asking = (cookie = `theme=dark; ${SESSION}=${reference}`) =>
    new Request('https://rebased.example.com/operator', { headers: { cookie } });

  return { operator, asking, instance };
};

describe('who operates this service', () => {
  it.each([
    ['listed alone', A_USER.username],
    ['listed among others, in another case', `someone-else, ${A_USER.username.toUpperCase()}\nanother`],
  ])('is a signed-in viewer whose username is %s', async (_case, operators) => {
    const { operator, asking } = await signedIn(operators);

    expect(await operator(asking())).toBe('operator');
  });

  it('is nobody signed in under a username not listed', async () => {
    const { operator, asking } = await signedIn('someone-else');

    expect(await operator(asking())).toBe('nobody');
  });

  it('is nobody without a session, however the viewer is listed', async () => {
    const { operator, asking } = await signedIn(A_USER.username);

    expect(await operator(asking('theme=dark'))).toBe('nobody');
  });

  it.each([
    ['nobody is listed', undefined],
    ['the list is blank', ' , '],
  ])('is nobody where %s, asking the instance nothing', async (_case, operators) => {
    const { operator, asking, instance } = await signedIn(operators);

    expect(await operator(asking())).toBe('nobody');
    expect(instance.sent).toEqual([]);
  });

  it('is unanswered where the instance does not say whose the session is', async () => {
    const { operator, asking } = await signedIn(A_USER.username, anInstance({ tokenInfo: { status: 500 } }));

    expect(await operator(asking())).toBe('unanswered');
  });

  it('asks the instance again for a write, rather than the answer it gave a moment ago', async () => {
    const { operator, asking, instance } = await signedIn(A_USER.username);

    await operator(asking());
    await operator(asking(), { afresh: true });

    expect(instance.sent.filter(({ url }) => url === tokenInfoAsked(instance)?.url)).toHaveLength(2);
  });
});

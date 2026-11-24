import { describe, expect, it } from 'vitest';
import { admits, gateSet, passwordHeld, SHORTEST_PASSWORD } from './gate';

const PASSWORD = 'a-password-long-enough-to-be-a-gate';

const OPERATED = { REBASED_OPERATORS: 'dmeister93' };

describe('the password a deployment is gated behind', () => {
  it.each([
    ['nothing is set', OPERATED],
    ['it is set to spaces', { ...OPERATED, REBASED_GATE_PASSWORD: '   ' }],
    [
      'it is short of the floor, nothing throttling a guess',
      { ...OPERATED, REBASED_GATE_PASSWORD: 'x'.repeat(SHORTEST_PASSWORD - 1) },
    ],
  ])('is none where %s, so /operator is answered 404', (_case, env) => {
    expect(passwordHeld(env)).toBeUndefined();
  });

  it.each([
    ['nobody is listed', undefined],
    ['the list is blank', ' , '],
  ])('is off rather than refused where %s to operate behind it', (_case, operators) => {
    expect(gateSet({ REBASED_GATE_PASSWORD: PASSWORD, REBASED_OPERATORS: operators })).toBeUndefined();
  });

  it('takes one at the floor, the length being what stands in for a lockout', () => {
    const given = 'x'.repeat(SHORTEST_PASSWORD);

    expect(passwordHeld({ ...OPERATED, REBASED_GATE_PASSWORD: given })).toBe(given);
  });

  it('admits the password and nothing else', async () => {
    expect(await admits(PASSWORD, PASSWORD)).toBe(true);
    expect(await admits(PASSWORD, `${PASSWORD} `)).toBe(false);
    expect(await admits(PASSWORD, PASSWORD.toUpperCase())).toBe(false);
    expect(await admits(PASSWORD, '')).toBe(false);
  });
});

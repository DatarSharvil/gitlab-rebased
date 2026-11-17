import { describe, expect, it } from 'vitest';
import { admits, passwordHeld, SHORTEST_PASSWORD } from './gate';

const PASSWORD = 'a-password-long-enough-to-be-a-gate';

describe('the password a deployment is gated behind', () => {
  it.each([
    ['nothing is set', {}],
    ['it is set to spaces', { REBASED_GATE_PASSWORD: '   ' }],
  ])('is none where %s, which is a deployment nobody has to unlock', (_case, env) => {
    expect(passwordHeld(env)).toBeUndefined();
  });

  it.each([['one just short of the floor', 'x'.repeat(SHORTEST_PASSWORD - 1)]])(
    'refuses %s, nothing here throttling a guess at it',
    (_case, given) => {
      expect(() => passwordHeld({ REBASED_GATE_PASSWORD: given })).toThrow('REBASED_GATE_PASSWORD');
    },
  );

  it('takes one at the floor, the length being what stands in for a lockout', () => {
    const given = 'x'.repeat(SHORTEST_PASSWORD);

    expect(passwordHeld({ REBASED_GATE_PASSWORD: given })).toBe(given);
  });

  it('admits the password and nothing else', async () => {
    expect(await admits(PASSWORD, PASSWORD)).toBe(true);
    expect(await admits(PASSWORD, `${PASSWORD} `)).toBe(false);
    expect(await admits(PASSWORD, PASSWORD.toUpperCase())).toBe(false);
    expect(await admits(PASSWORD, '')).toBe(false);
  });
});

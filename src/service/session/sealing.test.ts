import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { aSealing, aSessionKey } from '../testing/sealingDouble';
import { digestOf, sealingIn } from './sealing';

const A_KEY = aSessionKey();

const sealing = aSealing(A_KEY);

describe('a token sealed for a session', () => {
  it('opens to the token again under the session it was sealed for', () => {
    expect(sealing.opened(sealing.seal('a-token', 'its-reference'), 'its-reference')).toBe('a-token');
  });

  it('holds nothing of the token readable', () => {
    const sealed = sealing.seal('a-token', 'its-reference');

    expect(sealed).not.toContain('a-token');
    expect(Buffer.from(sealed, 'base64').toString('latin1')).not.toContain('a-token');
  });

  it('is sealed differently every time, so two rows holding one token do not say so', () => {
    expect(sealing.seal('a-token', 'its-reference')).not.toBe(sealing.seal('a-token', 'its-reference'));
  });

  it('opens to nothing under another session, so a sealed token moved to another row is no use there', () => {
    expect(sealing.opened(sealing.seal('a-token', 'its-reference'), 'another-reference')).toBeUndefined();
  });

  it('opens to nothing under another key, which is what a rotated key leaves every session held under the old', () => {
    expect(aSealing().opened(sealing.seal('a-token', 'its-reference'), 'its-reference')).toBeUndefined();
  });

  it.each([
    ['altered', (sealed: string) => `${sealed.slice(0, -4)}AAA=`],
    ['cut short', (sealed: string) => sealed.slice(0, 16)],
    ['empty', () => ''],
  ])('opens to nothing where what was sealed is %s', (_case, altered) => {
    expect(sealing.opened(altered(sealing.seal('a-token', 'its-reference')), 'its-reference')).toBeUndefined();
  });
});

describe('the key a deployment seals sessions under', () => {
  it.each([
    ['unset', undefined],
    ['spaces', '   '],
    ['too short', randomBytes(16).toString('base64')],
    ['too long', randomBytes(48).toString('base64')],
    ['not base64', `${'!'.repeat(43)}=`],
  ])('is refused where it is %s, naming the variable and the command that makes one', (_case, given) => {
    expect(sealingIn({ REBASED_SESSION_KEY: given })).toEqual({
      whyNot: expect.stringMatching(/REBASED_SESSION_KEY.*openssl rand -base64 32/),
    });
  });

  it('is never quoted in the refusal, being a secret', () => {
    const given = randomBytes(31).toString('base64');

    expect(JSON.stringify(sealingIn({ REBASED_SESSION_KEY: given }))).not.toContain(given);
  });

  it('is read with the spaces around it trimmed, as a pasted secret often carries them', () => {
    const padded = aSealing(` ${A_KEY}\n`);

    expect(padded.opened(sealing.seal('a-token', 'its-reference'), 'its-reference')).toBe('a-token');
  });
});

describe('the digest a session is filed under', () => {
  it('is the same for one reference every time, and is not the reference', () => {
    expect(digestOf('its-reference')).toBe(digestOf('its-reference'));
    expect(digestOf('its-reference')).not.toContain('its-reference');
    expect(digestOf('its-reference')).not.toBe(digestOf('another-reference'));
  });
});

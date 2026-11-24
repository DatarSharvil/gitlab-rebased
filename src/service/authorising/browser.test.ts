import { describe, expect, it } from 'vitest';
import { LIFETIME_SECONDS } from '../testing/authorisationDouble';
import { untilExpiry } from './browser';

const AUTHORISED_AT = Date.parse('2027-01-02T03:04:05.000Z');

const EXPIRES_AT = AUTHORISED_AT + LIFETIME_SECONDS * 1000;

describe('the wait until an authorisation expires', () => {
  it('is none at all for one already expired, so a timer set to it fires at once', () => {
    expect(untilExpiry(EXPIRES_AT, EXPIRES_AT + 1)).toBe(0);
  });

  it('is nothing for a lifetime longer than a timer can be set to', () => {
    expect(untilExpiry(AUTHORISED_AT + 2 ** 31, AUTHORISED_AT)).toBeUndefined();
    expect(untilExpiry(AUTHORISED_AT + 2 ** 31 - 1, AUTHORISED_AT)).toBe(2 ** 31 - 1);
  });
});

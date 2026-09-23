import { describe, expect, it } from 'vitest';
import { LIFETIME_SECONDS } from '../testing/authorisationDouble';
import { aTab } from '../testing/browserDouble';
import type { Authorisation } from './authorisation';
import { authorisationIn, holdAuthorisation, releaseAuthorisation, untilExpiry } from './browser';

const AUTHORISED_AT = Date.parse('2027-01-02T03:04:05.000Z');

const held = (over: Partial<Authorisation> = {}): Authorisation => ({
  accessToken: 'an-access-token',
  expiresAt: AUTHORISED_AT + LIFETIME_SECONDS * 1000,
  ...over,
});

describe('the authorisation a tab holds', () => {
  it('is what came back from the instance, read back whole', () => {
    const tab = aTab();
    holdAuthorisation(tab, held());

    expect(authorisationIn(tab, AUTHORISED_AT)).toEqual(held());
  });

  it('is none in a tab holding none, which is every tab that did not sign in', () => {
    expect(authorisationIn(aTab(), AUTHORISED_AT)).toBeUndefined();
  });

  it('is none once signed out, and the tab is left holding nothing', () => {
    const tab = aTab();
    holdAuthorisation(tab, held());
    releaseAuthorisation(tab);

    expect(authorisationIn(tab, AUTHORISED_AT)).toBeUndefined();
    expect(tab.holding()).toEqual([]);
  });

  it.each([
    ['not JSON at all', 'signed-in'],
    ['JSON that is not an object', '"an-access-token"'],
    ['an object with no token in it', '{"expiresAt":1}'],
    ['one whose token is empty', '{"accessToken":"","expiresAt":1}'],
    ['one whose expiry is not a number', '{"accessToken":"a-token","expiresAt":"later"}'],
  ])('is none where the tab holds %s, and the tab is left holding nothing', (_case, forged) => {
    const tab = aTab();
    holdAuthorisation(tab, held());
    for (const key of tab.holding()) tab.setItem(key, forged);

    expect(authorisationIn(tab, AUTHORISED_AT)).toBeUndefined();
    expect(tab.holding()).toEqual([]);
  });

  it('is none once it has expired, whatever the tab still holds', () => {
    const tab = aTab();
    const authorisation = held();
    holdAuthorisation(tab, authorisation);

    expect(authorisationIn(tab, authorisation.expiresAt - 1)).toEqual(authorisation);
    expect(authorisationIn(tab, authorisation.expiresAt)).toBeUndefined();
  });

  it('is dropped from the tab by the read that found it expired', () => {
    const tab = aTab();
    const authorisation = held();
    holdAuthorisation(tab, authorisation);
    authorisationIn(tab, authorisation.expiresAt);

    expect(tab.holding()).toEqual([]);
  });
});

describe('the wait until an authorisation expires', () => {
  it('is what is left of it', () => {
    expect(untilExpiry(held().expiresAt, AUTHORISED_AT)).toBe(LIFETIME_SECONDS * 1000);
  });

  it('is none at all for one already expired, so a timer set to it fires at once', () => {
    expect(untilExpiry(held().expiresAt, AUTHORISED_AT + LIFETIME_SECONDS * 1000 + 1)).toBe(0);
  });

  it('is nothing for a lifetime longer than a timer can be set to', () => {
    expect(untilExpiry(AUTHORISED_AT + 2 ** 31, AUTHORISED_AT)).toBeUndefined();
    expect(untilExpiry(AUTHORISED_AT + 2 ** 31 - 1, AUTHORISED_AT)).toBe(2 ** 31 - 1);
  });
});

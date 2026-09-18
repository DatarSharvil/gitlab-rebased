import { describe, expect, it } from 'vitest';
import { LIFETIME_SECONDS } from '../testing/authorisationDouble';
import { aJar, type HeldJar } from '../testing/browserDouble';
import type { Authorisation } from './authorisation';
import {
  AUTHORISATION,
  authorisationIn,
  authorisationSent,
  holdAuthorisation,
  releaseAuthorisation,
  untilExpiry,
} from './browser';

const AUTHORISED_AT = Date.parse('2027-01-02T03:04:05.000Z');

const held = (over: Partial<Authorisation> = {}): Authorisation => ({
  accessToken: 'an-access-token',
  expiresAt: AUTHORISED_AT + LIFETIME_SECONDS * 1000,
  ...over,
});

const attributesOf = (jar: HeldJar): string =>
  jar
    .written()
    .at(-1)
    ?.split(';')
    .slice(1)
    .map((attribute) => attribute.trim())
    .join('; ') ?? '';

describe('the authorisation a browser holds', () => {
  it('is what came back from the instance, read back whole', () => {
    const jar = aJar();
    holdAuthorisation(jar, held(), AUTHORISED_AT, false);

    expect(authorisationIn(jar, AUTHORISED_AT)).toEqual(held());
  });

  it('is none in a browser holding none, which is every first visit', () => {
    expect(authorisationIn(aJar(), AUTHORISED_AT)).toBeUndefined();
  });

  it('is none once signed out, and the browser is left holding nothing', () => {
    const jar = aJar();
    holdAuthorisation(jar, held(), AUTHORISED_AT, false);
    releaseAuthorisation(jar, false);

    expect(authorisationIn(jar, AUTHORISED_AT)).toBeUndefined();
    expect(jar.read()).toBe('');
  });

  it('travels as one cookie, at a path every route is under', () => {
    const jar = aJar();
    holdAuthorisation(jar, held(), AUTHORISED_AT, false);

    expect(jar.read()).toContain(`${AUTHORISATION}=`);
    expect(attributesOf(jar)).toContain('Path=/');
  });

  it('is not sent to another site, though it is sent on the navigation back from the instance', () => {
    const jar = aJar();
    holdAuthorisation(jar, held(), AUTHORISED_AT, false);

    expect(attributesOf(jar)).toContain('SameSite=Lax');
  });

  it('is dropped by the browser when the authorisation expires, not after', () => {
    const jar = aJar();
    holdAuthorisation(jar, held(), AUTHORISED_AT, false);

    expect(attributesOf(jar)).toContain(`Max-Age=${LIFETIME_SECONDS}`);
  });

  it('is written to expire at once where the authorisation already has, so nothing is left holding it', () => {
    const jar = aJar();
    holdAuthorisation(jar, held(), AUTHORISED_AT + LIFETIME_SECONDS * 1000 + 1, false);

    expect(attributesOf(jar)).toContain('Max-Age=0');
    expect(jar.read()).toBe('');
  });

  it('is not claimed to be anything a script cannot read, which it cannot be', () => {
    const jar = aJar();
    holdAuthorisation(jar, held(), AUTHORISED_AT, false);

    expect(attributesOf(jar)).not.toContain('HttpOnly');
  });

  it.each([
    ['over HTTPS, where a browser will keep it', true, true],
    ['not where the page is on plain HTTP, or the browser discards it', false, false],
  ])('is claimed secure %s', (_case, secure, claimed) => {
    const jar = aJar();
    holdAuthorisation(jar, held(), AUTHORISED_AT, secure);

    expect(attributesOf(jar).includes('Secure')).toBe(claimed);
  });

  it.each([
    ['not JSON at all', 'signed-in'],
    ['JSON that is not an object', '"an-access-token"'],
    ['an object with no token in it', '{"expiresAt":1}'],
    ['one whose token is empty', '{"accessToken":"","expiresAt":1}'],
    ['one whose expiry is not a number', '{"accessToken":"a-token","expiresAt":"later"}'],
  ])('is none where the browser holds %s', (_case, forged) => {
    const jar = aJar();
    jar.write(`${AUTHORISATION}=${encodeURIComponent(forged)}`);

    expect(authorisationIn(jar, AUTHORISED_AT)).toBeUndefined();
  });

  // A browser sends every cookie for the path at once, and nothing says this one is first.
  it('is found among whatever else the browser is holding', () => {
    const jar = aJar();
    jar.write('theme=dark; Path=/');
    holdAuthorisation(jar, held(), AUTHORISED_AT, false);
    jar.write('_gitlab_session=whatever; Path=/');

    expect(authorisationIn(jar, AUTHORISED_AT)).toEqual(held());
  });

  it('is none once it has expired, whatever the browser still holds', () => {
    const jar = aJar();
    const authorisation = held();
    holdAuthorisation(jar, authorisation, AUTHORISED_AT, false);

    expect(authorisationIn(jar, authorisation.expiresAt - 1)).toEqual(authorisation);
    expect(authorisationIn(jar, authorisation.expiresAt)).toBeUndefined();
  });

  it('is dropped from the browser by the read that found it expired', () => {
    const jar = aJar();
    const authorisation = held();
    holdAuthorisation(jar, authorisation, AUTHORISED_AT, false);
    authorisationIn(jar, authorisation.expiresAt);

    expect(jar.read()).toBe('');
  });
});

describe('the authorisation a request arrives with', () => {
  it('is the one the browser was holding, read out of the header it sent', () => {
    const jar = aJar();
    holdAuthorisation(jar, held(), AUTHORISED_AT, false);

    expect(authorisationSent(jar.read(), AUTHORISED_AT)).toEqual(held());
  });

  it.each([
    ['nothing at all', undefined],
    ['no cookies', ''],
    ['none of this service’s', 'theme=dark; _gitlab_session=whatever'],
  ])('is none where the request carried %s', (_case, header) => {
    expect(authorisationSent(header, AUTHORISED_AT)).toBeUndefined();
  });

  it.each([
    ['forged', 'signed-in'],
    ['an object with no token in it', '{"expiresAt":1}'],
  ])('is none where the request carried one %s', (_case, forged) => {
    expect(authorisationSent(`${AUTHORISATION}=${encodeURIComponent(forged)}`, AUTHORISED_AT)).toBeUndefined();
  });

  it('is none once it has expired, the request being no earlier than its own clock', () => {
    const jar = aJar();
    holdAuthorisation(jar, held(), AUTHORISED_AT, false);

    expect(authorisationSent(jar.read(), held().expiresAt)).toBeUndefined();
  });

  it('is read the same whether or not whatever handed it over decoded it first, a browser sending it encoded', () => {
    const encoded = `${AUTHORISATION}=${encodeURIComponent(JSON.stringify(held()))}`;

    expect(authorisationSent(encoded, AUTHORISED_AT)).toEqual(held());
    expect(authorisationSent(decodeURIComponent(encoded), AUTHORISED_AT)).toEqual(held());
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

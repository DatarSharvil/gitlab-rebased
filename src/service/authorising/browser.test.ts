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

  // A cookie is what the browser sends on a plain navigation, which is the only way a server can
  // know who is looking before it renders.
  it('travels as one cookie, at a path every route is under', () => {
    const jar = aJar();
    holdAuthorisation(jar, held(), AUTHORISED_AT, false);

    expect(jar.read()).toContain(`${AUTHORISATION}=`);
    expect(attributesOf(jar)).toContain('Path=/');
  });

  // Lax rather than Strict: the browser arrives at the callback from the instance, and a page that
  // cannot read its own cookie on the navigation that set it signs nobody in.
  it('is not sent to another site, that being what would send it to one', () => {
    const jar = aJar();
    holdAuthorisation(jar, held(), AUTHORISED_AT, false);

    expect(attributesOf(jar)).toContain('SameSite=Lax');
  });

  // The cookie cannot outlive what is in it: an expiry the browser enforces is one less place the
  // credential can be found after it stopped being one.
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

  // `HttpOnly` is not available to a cookie a script sets, and would stop the browser gather
  // reading the token it was granted. So the token is script-readable, as it was before.
  it('is not claimed to be anything a script cannot read, which it cannot be', () => {
    const jar = aJar();
    holdAuthorisation(jar, held(), AUTHORISED_AT, false);

    expect(attributesOf(jar)).not.toContain('HttpOnly');
  });

  // A browser discards a `Secure` cookie set over plain HTTP, so claiming it where the page is not
  // on HTTPS is a browser that holds nothing — which is every run on a machine with no certificate.
  it.each([
    ['over HTTPS, where a browser will keep it', true, true],
    ['not where the page is on plain HTTP, or the browser discards it', false, false],
  ])('is claimed secure %s', (_case, secure, claimed) => {
    const jar = aJar();
    holdAuthorisation(jar, held(), AUTHORISED_AT, secure);

    expect(attributesOf(jar).includes('Secure')).toBe(claimed);
  });

  // Anyone with the console open can write this cookie, so what comes out of it is parsed rather
  // than trusted — and an authorisation with no token is a signed-in state nothing can act on.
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

// The same cookie, as the server sees it: `document.cookie` and the `Cookie` header are one format,
// and a projection chosen off a second reading of it would be chosen off a second answer.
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

  // The whole of what this decides is whether to serve somebody their own private figures, and the
  // cookie deciding it is one anyone with the console open can write.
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

  // A browser writes the value encoded and sends it back that way; a server-side reader that
  // decoded it first would be the one that has to be right about whether its caller already did.
  it('is read the same whether or not whatever handed it over decoded it first', () => {
    const encoded = `${AUTHORISATION}=${encodeURIComponent(JSON.stringify(held()))}`;

    expect(authorisationSent(encoded, AUTHORISED_AT)).toEqual(held());
    expect(authorisationSent(decodeURIComponent(encoded), AUTHORISED_AT)).toEqual(held());
  });
});

// A page open when the authorisation runs out has to return to its open form then, rather than at
// whatever navigation happens next, so the wait is a number somebody has to be able to set a timer
// to. What a timer cannot be set to is the part no caller can work out for itself.
describe('the wait until an authorisation expires', () => {
  it('is what is left of it', () => {
    expect(untilExpiry(held().expiresAt, AUTHORISED_AT)).toBe(LIFETIME_SECONDS * 1000);
  });

  it('is none at all for one already expired, so a timer set to it fires at once', () => {
    expect(untilExpiry(held().expiresAt, AUTHORISED_AT + LIFETIME_SECONDS * 1000 + 1)).toBe(0);
  });

  // A timer set past what it can hold fires immediately, which would sign a viewer out in the
  // moment they signed in. Nothing to wait for is the answer; the read still finds it expired.
  it('is nothing for a lifetime longer than a timer can be set to', () => {
    expect(untilExpiry(AUTHORISED_AT + 2 ** 31, AUTHORISED_AT)).toBeUndefined();
    expect(untilExpiry(AUTHORISED_AT + 2 ** 31 - 1, AUTHORISED_AT)).toBe(2 ** 31 - 1);
  });
});

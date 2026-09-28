import { describe, expect, it } from 'vitest';
import { aPathHere } from '../authorising/authorisation';
import { admits, COOKIE_NAME, passwordHeld, SHORTEST_PASSWORD, unlocked, unlockedCookie } from './gate';

const PASSWORD = 'a-password-long-enough-to-be-a-gate';

const asking = (cookie?: string): Request =>
  new Request('https://rebased.example.com/', { headers: cookie === undefined ? {} : { cookie } });

const tokenIn = (setCookie: string): string => setCookie.slice(`${COOKIE_NAME}=`.length).split(';')[0];

describe('the password a deployment is gated behind', () => {
  it('is the one the deployment was given', () => {
    expect(passwordHeld({ REBASED_GATE_PASSWORD: PASSWORD })).toBe(PASSWORD);
  });

  it.each([
    ['nothing is set', {}],
    ['it is set to nothing', { REBASED_GATE_PASSWORD: '' }],
    ['it is set to spaces', { REBASED_GATE_PASSWORD: '   ' }],
  ])('is none where %s, which is a deployment nobody has to unlock', (_case, env) => {
    expect(passwordHeld(env)).toBeUndefined();
  });

  it.each([
    ['one a person would pick', '123'],
    ['one just short of the floor', 'x'.repeat(SHORTEST_PASSWORD - 1)],
  ])('refuses %s, nothing here throttling a guess at it', (_case, given) => {
    expect(() => passwordHeld({ REBASED_GATE_PASSWORD: given })).toThrow('REBASED_GATE_PASSWORD');
  });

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

  it('compares two digests, so a wrong password of any length costs the same to refuse', async () => {
    expect(await admits(PASSWORD, 'x')).toBe(false);
    expect(await admits(PASSWORD, 'x'.repeat(4096))).toBe(false);
  });
});

describe('the cookie a reader is let back in with', () => {
  it('carries no password, so what a browser keeps cannot be read back into one', async () => {
    const cookie = await unlockedCookie(PASSWORD);

    expect(cookie).not.toContain(PASSWORD);
    expect(tokenIn(cookie)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is kept from scripts and from other sites, and expires', async () => {
    const cookie = await unlockedCookie(PASSWORD);

    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/');
    expect(cookie).toMatch(/Max-Age=\d+/);
  });

  it('is sent over https and nothing else, whatever scheme the request itself arrived on', async () => {
    expect(
      await unlockedCookie(PASSWORD),
      'a deployment terminates TLS in front of this, so the request arrives over http and the scheme it carries says nothing about the browser’s. Asking it, or a header a proxy set, is a way to be talked out of Secure.',
    ).toContain('Secure');
  });

  it('lets a reader who presents it back in', async () => {
    const cookie = await unlockedCookie(PASSWORD);

    expect(await unlocked(asking(`${COOKIE_NAME}=${tokenIn(cookie)}`), PASSWORD)).toBe(true);
  });

  it('is read out from beside whatever else a browser sent', async () => {
    const cookie = await unlockedCookie(PASSWORD);
    const sent = `theme=dark; ${COOKIE_NAME}=${tokenIn(cookie)}; other=1`;

    expect(await unlocked(asking(sent), PASSWORD)).toBe(true);
  });

  it.each([
    ['nothing was sent', undefined],
    ['another cookie was', 'theme=dark'],
    ['it holds the password itself', `${COOKIE_NAME}=${PASSWORD}`],
    ['it holds something else', `${COOKIE_NAME}=not-the-token`],
  ])('lets nobody in where %s', async (_case, sent) => {
    expect(await unlocked(asking(sent), PASSWORD)).toBe(false);
  });

  it('lets nobody in on a cookie minted for another password', async () => {
    const cookie = await unlockedCookie('another-password-that-is-long-enough');

    expect(await unlocked(asking(`${COOKIE_NAME}=${tokenIn(cookie)}`), PASSWORD)).toBe(false);
  });
});

describe('where a reader is sent back to', () => {
  const ORIGIN = 'https://rebased.example.com';

  const back = (given: string): string => aPathHere(given, ORIGIN);

  it('is the path they asked for', () => {
    expect(back('/dmeister93/2025')).toBe('/dmeister93/2025');
    expect(back('/gather?year=2025')).toBe('/gather?year=2025');
  });

  it.each([
    ['another site', 'https://example.com/'],
    ['another site on the scheme the browser is already on', '//example.com/'],
    ['another site behind a backslash, which a browser reads as a second slash', '/\\example.com'],
    ['another site behind a leading backslash', '\\/example.com'],
    ['another site behind two backslashes', '\\\\example.com'],
  ])('is the front page where %s was asked for, so an unlock cannot be aimed off this site', (_case, given) => {
    expect(back(given)).toBe('/');
  });

  it.each([
    ['a dot segment', '/.//example.com'],
    ['a parent segment', '/a/..//example.com'],
    ['a dot segment and a backslash', '/.\\\\example.com'],
    ['this origin, spelled out', `${ORIGIN}//example.com`],
  ])('confines a return path that normalises to another origin, behind %s', (_case, given) => {
    expect(back(given)).toBe('/');
  });
});

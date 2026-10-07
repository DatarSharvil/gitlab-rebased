import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aSessionKey } from '../testing/sealingDouble';
import { writtenLines } from '../testing/stdout';
import { applicationIn, applicationOffered, signInOffered } from './registration';

const REGISTERED = {
  REBASED_INSTANCE_URL: 'https://gitlab.example.com',
  REBASED_OAUTH_CLIENT_ID: 'an-application-id',
};

describe('the application the deployment registered', () => {
  it('is the one the deployment registered, on the instance it registered it with', () => {
    expect(applicationIn(REGISTERED)).toEqual({
      instanceUrl: 'https://gitlab.example.com',
      clientId: 'an-application-id',
    });
  });

  it.each([
    ['no instance is named', { REBASED_OAUTH_CLIENT_ID: 'an-application-id' }],
    ['no application is named', { REBASED_INSTANCE_URL: 'https://gitlab.example.com' }],
    ['either is set to spaces', { ...REGISTERED, REBASED_INSTANCE_URL: '   ' }],
  ])('is none where %s, which is a service that serves reports and offers no sign-in', (_case, env) => {
    expect(applicationIn(env)).toBeUndefined();
  });

  it('names the instance without a trailing slash, whichever way the variable was written', () => {
    expect(applicationIn({ ...REGISTERED, REBASED_INSTANCE_URL: 'https://gitlab.example.com/' })?.instanceUrl).toBe(
      'https://gitlab.example.com',
    );
  });

  it('keeps the path an instance is served from, there being instances served from one', () => {
    expect(applicationIn({ ...REGISTERED, REBASED_INSTANCE_URL: 'https://example.com/gitlab' })?.instanceUrl).toBe(
      'https://example.com/gitlab',
    );
  });

  it.each([
    ['is no address', 'gitlab.example.com'],
    ['is on no scheme a browser will follow', 'javascript:alert(1)'],
    ['carries a query, which every address built from it would carry into the middle', 'https://gitlab.example.com?a=1'], // biome-ignore format: one case a line
    ['carries a fragment, likewise', 'https://gitlab.example.com#top'],
    ['carries credentials, which would be sent to it on every request', 'https://user:pass@gitlab.example.com'],
  ])('fails, naming the variable, where the instance %s', (_case, instanceUrl) => {
    expect(() => applicationIn({ ...REGISTERED, REBASED_INSTANCE_URL: instanceUrl })).toThrow('REBASED_INSTANCE_URL');
  });
});

describe('sign-in, as the service says at start whether it offers it', () => {
  it('is offered with the application registered and a key to seal its sessions under', () => {
    expect(signInOffered({ ...REGISTERED, REBASED_SESSION_KEY: aSessionKey() })).toEqual({
      application: applicationIn(REGISTERED),
    });
  });

  it.each([
    ['no key is set', {}],
    ['the key is no key', { REBASED_SESSION_KEY: 'a-password' }],
  ])('is withheld where %s, naming the variable', (_case, key) => {
    expect(signInOffered({ ...REGISTERED, ...key })).toEqual({
      whyNot: expect.stringContaining('REBASED_SESSION_KEY'),
    });
  });

  it('names the registration where neither it nor the key is set', () => {
    expect(signInOffered({})).toEqual({ whyNot: expect.stringContaining('REBASED_OAUTH_CLIENT_ID') });
  });
});

describe('the application a route offers', () => {
  let said: Record<string, unknown>[] = [];

  beforeEach(() => {
    said = writtenLines();
    vi.stubEnv('REBASED_OAUTH_CLIENT_ID', REGISTERED.REBASED_OAUTH_CLIENT_ID);
    vi.stubEnv('REBASED_INSTANCE_URL', 'gitlab.example.com');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('is none where a variable is set to something unusable, and writes nothing, `Service started` having said why', () => {
    expect(applicationOffered()).toBeUndefined();
    expect(said).toEqual([]);
  });
});

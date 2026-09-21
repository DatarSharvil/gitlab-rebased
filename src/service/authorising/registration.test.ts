import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logger } from '~/cli/run/logger';
import { applicationIn, applicationOffered } from './registration';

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
    ['nothing is set', {}],
    ['no instance is named', { REBASED_OAUTH_CLIENT_ID: 'an-application-id' }],
    ['no application is named', { REBASED_INSTANCE_URL: 'https://gitlab.example.com' }],
    ['either is set to nothing', { ...REGISTERED, REBASED_OAUTH_CLIENT_ID: '' }],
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

describe('the application a route offers', () => {
  const said: string[] = [];

  beforeEach(() => {
    vi.spyOn(logger, 'error').mockImplementation((line) => void said.push(line));
    vi.stubEnv('REBASED_OAUTH_CLIENT_ID', REGISTERED.REBASED_OAUTH_CLIENT_ID);
    vi.stubEnv('REBASED_INSTANCE_URL', 'gitlab.example.com');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('is none where a variable is set to something unusable, and the log is what says so', () => {
    expect(applicationOffered()).toBeUndefined();
    expect(said.join('\n')).toContain('REBASED_INSTANCE_URL');

    // Said once and not once per request, a deployment that got it wrong answering every one.
    said.length = 0;

    expect(applicationOffered()).toBeUndefined();
    expect(said).toEqual([]);
  });
});

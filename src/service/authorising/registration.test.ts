import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logger } from '~/cli/logger';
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

  // Registering one cannot be done from a browser and is per-instance, so a deployment that has
  // not done it serves reports and offers no sign-in — rather than failing to answer at all.
  it.each([
    ['nothing is set', {}],
    ['no instance is named', { REBASED_OAUTH_CLIENT_ID: 'an-application-id' }],
    ['no application is named', { REBASED_INSTANCE_URL: 'https://gitlab.example.com' }],
    ['either is set to nothing', { ...REGISTERED, REBASED_OAUTH_CLIENT_ID: '' }],
    ['either is set to spaces', { ...REGISTERED, REBASED_INSTANCE_URL: '   ' }],
  ])('is none where %s, which is a service that serves reports and offers no sign-in', (_case, env) => {
    expect(applicationIn(env)).toBeUndefined();
  });

  // Every address the dance builds is resolved against this one, so a trailing slash there is a
  // `//oauth/authorize` the instance has no route for.
  it('names the instance without a trailing slash, whichever way the variable was written', () => {
    expect(applicationIn({ ...REGISTERED, REBASED_INSTANCE_URL: 'https://gitlab.example.com/' })?.instanceUrl).toBe(
      'https://gitlab.example.com',
    );
  });

  // A self-managed instance can be served from under a path, and every address the dance builds is
  // that one with an endpoint on the end of it.
  it('keeps the path an instance is served from, there being instances served from one', () => {
    expect(applicationIn({ ...REGISTERED, REBASED_INSTANCE_URL: 'https://example.com/gitlab' })?.instanceUrl).toBe(
      'https://example.com/gitlab',
    );
  });

  // A typo here is an authorisation screen nobody reaches, and the operator set the variable on
  // purpose: failing on it is what makes the mistake visible.
  it.each([
    ['is no address', 'gitlab.example.com'],
    ['is on no scheme a browser will follow', 'javascript:alert(1)'],
    ['carries a query, which every address built from it would carry into the middle', 'https://gitlab.example.com?a=1'], // prettier-ignore
    ['carries a fragment, likewise', 'https://gitlab.example.com#top'],
    ['carries credentials, which would be sent to it on every request', 'https://user:pass@gitlab.example.com'],
  ])('fails, naming the variable, where the instance %s', (_case, instanceUrl) => {
    expect(() => applicationIn({ ...REGISTERED, REBASED_INSTANCE_URL: instanceUrl })).toThrow('REBASED_INSTANCE_URL');
  });
});

// Sign-in is additive: a report is served to whoever asks whether or not anyone can sign in. So a
// variable set to something unusable reaches the log rather than the response, or a typo in a
// variable about signing in is a service that answers nobody about anything.
//
// One case, because the answer is read once for the process: `applicationIn` above is where the
// rest of what the variables can say is asserted.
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

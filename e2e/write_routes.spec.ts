import { request as httpRequest } from 'node:http';
import { expect, test } from '@playwright/test';
import { SESSION_PATH } from '~/service/authorising/session';
import { COOKIE_NAME, PASSWORD_FIELD, RETURN_FIELD } from '~/service/gating/gate';
import { PUBLISH_LIMIT_BYTES } from '~/service/writing/admitting';
import { PUBLISH_PATH } from '~/shared/publishing';
import { GATE_PASSWORD, gatedUrl } from './gated';
import { accountToken } from './instance';
import { aSession } from './signed_in';

const AN_HOUR_MS = 60 * 60 * 1000;

const ANOTHER_SITE = 'https://attacker.example';

const A_VIEWER = { account: 8_100_009, username: 'rebased-cross-origin' };

const MB = 1024 * 1024;

const ANSWER_WITHIN_MS = 5_000;

interface RawRequest {
  readonly method?: string;
  readonly headers: Record<string, string | number>;
  readonly body: string;
  /** Left open, a service that reads the body waits for the rest of it and never answers. */
  readonly finished: boolean;
}

/** Below Playwright's client, which always declares a length and always sends the body it declared. */
const answeredTo = (at: string, { method = 'POST', headers, body, finished }: RawRequest): Promise<number> =>
  new Promise((resolve, reject) => {
    const asked = httpRequest(at, { method, headers });
    const timer = setTimeout(() => {
      asked.destroy();
      reject(new Error(`No answer within ${ANSWER_WITHIN_MS} ms: the service is waiting for the body`));
    }, ANSWER_WITHIN_MS);

    asked.on('response', (answer) => {
      clearTimeout(timer);
      resolve(answer.statusCode ?? 0);
      asked.destroy();
    });
    asked.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    asked.write(body);
    if (finished) asked.end();
  });

const JSON_TYPE = { 'content-type': 'application/json' };

test.describe('a write carrying a cookie', () => {
  test('refuses a state-changing request carrying a cookie from another origin', async ({ request }) => {
    const { cookie } = await aSession(A_VIEWER, AN_HOUR_MS);

    const ended = await request.delete(SESSION_PATH, { headers: { cookie, origin: ANOTHER_SITE } });

    expect(ended.status()).toBe(403);
    expect((await request.get(SESSION_PATH, { headers: { cookie } })).status()).toBe(200);
  });

  test('refuses one carrying a cookie and no Origin', async ({ request }) => {
    const { cookie } = await aSession(A_VIEWER, AN_HOUR_MS);

    expect((await request.delete(SESSION_PATH, { headers: { cookie } })).status()).toBe(403);
  });

  test('accepts the gate’s form posted through a TLS-terminating proxy', async ({ request }) => {
    const unlocked = await request.post(`${gatedUrl()}/unlock`, {
      form: { [PASSWORD_FIELD]: GATE_PASSWORD, [RETURN_FIELD]: '/' },
      headers: { cookie: 'theme=dark', origin: gatedUrl().replace(/^http:/, 'https:') },
      maxRedirects: 0,
    });

    expect(unlocked.status()).toBe(303);
    expect(unlocked.headers()['set-cookie']).toContain(`${COOKIE_NAME}=`);
  });

  test('refuses the gate’s form posted from another origin', async ({ request }) => {
    const unlocked = await request.post(`${gatedUrl()}/unlock`, {
      form: { [PASSWORD_FIELD]: GATE_PASSWORD, [RETURN_FIELD]: '/' },
      headers: { cookie: 'theme=dark', origin: ANOTHER_SITE },
      maxRedirects: 0,
    });

    expect(unlocked.status()).toBe(403);
  });
});

test.describe('the gate’s form', () => {
  const FORM_TYPE = { 'content-type': 'application/x-www-form-urlencoded' };

  test('refuses a body without a declared length', async () => {
    const status = await answeredTo(`${gatedUrl()}/unlock`, {
      headers: { ...FORM_TYPE, 'transfer-encoding': 'chunked' },
      body: `${PASSWORD_FIELD}=`,
      finished: false,
    });

    expect(status).toBe(411);
  });

  test('answers a body over the limit with 413, without reading it', async () => {
    const status = await answeredTo(`${gatedUrl()}/unlock`, {
      headers: { ...FORM_TYPE, 'content-length': MB },
      body: `${PASSWORD_FIELD}=`,
      finished: false,
    });

    expect(status).toBe(413);
  });
});

test.describe('a report sent to the service', () => {
  const presenting = { authorization: `Bearer ${accountToken(A_VIEWER.account, A_VIEWER.username)}` };

  test('refuses a body without a declared length', async ({ baseURL }) => {
    const status = await answeredTo(`${baseURL}${PUBLISH_PATH}`, {
      headers: { ...JSON_TYPE, ...presenting, 'transfer-encoding': 'chunked' },
      body: '{}',
      finished: true,
    });

    expect(status).toBe(411);
  });

  test('refuses a body that is not declared JSON', async ({ request }) => {
    const answer = await request.post(PUBLISH_PATH, {
      headers: { ...presenting, 'content-type': 'text/plain' },
      data: '{}',
    });

    expect(answer.status()).toBe(415);
  });

  test('answers a body over the limit with 413, without reading it', async ({ baseURL }) => {
    const status = await answeredTo(`${baseURL}${PUBLISH_PATH}`, {
      headers: { ...JSON_TYPE, ...presenting, 'content-length': PUBLISH_LIMIT_BYTES + 1 },
      body: '{',
      finished: false,
    });

    expect(status).toBe(413);
  });

  test('reads no body before the sender is verified', async ({ baseURL }) => {
    const status = await answeredTo(`${baseURL}${PUBLISH_PATH}`, {
      headers: { ...JSON_TYPE, 'content-length': 64 },
      body: '{',
      finished: false,
    });

    expect(status).toBe(401);
  });
});

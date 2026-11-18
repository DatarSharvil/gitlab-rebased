import { lookup } from 'node:dns/promises';
import { request as httpRequest } from 'node:http';
import { connect } from 'node:net';
import { expect, test } from '@playwright/test';
import { COOKIE_NAME, PASSWORD_FIELD } from '~/service/operator/gate';
import { UNLOCK_PATH } from '~/service/operator/operating';
import { GATE_PASSWORD } from './operator';
import { anOperatorsSession } from './signed_in';

const MB = 1024 * 1024;

const ANSWER_WITHIN_MS = 5_000;

interface RawRequest {
  readonly method?: string;
  readonly headers: Record<string, string | number>;
  readonly body: string;
  readonly finished: boolean;
}

const opens = (host: string, port: number): Promise<boolean> =>
  new Promise((answer) => {
    const probe = connect({ host, port }, () => {
      probe.destroy();
      answer(true);
    });
    probe.on('error', () => answer(false));
  });

/** The service listens on one of the addresses `localhost` resolves to, and the client may try only another. */
const listeningAt = async ({ hostname, port }: URL): Promise<string> => {
  for (const { address } of await lookup(hostname, { all: true })) {
    if (await opens(address, Number(port))) return address;
  }
  return hostname;
};

const stillUp = (at: string): Promise<string> =>
  fetch(new URL('/up', at)).then(
    (answer) => `answered ${answer.status}`,
    (why: Error) => `did not answer either: ${why.cause instanceof Error ? why.cause.message : why.message}`,
  );

/** Below Playwright's client, which always declares a length and always sends the body it declared. */
const answeredTo = async (at: string, { method = 'POST', headers, body, finished }: RawRequest): Promise<number> => {
  const url = new URL(at);
  const host = await listeningAt(url);

  return new Promise((resolve, reject) => {
    const asked = httpRequest(at, { hostname: host, method, headers: { host: url.host, ...headers } });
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
      void stillUp(at).then((up) => reject(new Error(`${error.message}, while /up ${up}`, { cause: error })));
    });
    asked.write(body);
    if (finished) asked.end();
  });
};

test.describe('a write carrying a cookie', () => {
  test('accepts the gate’s form posted through a TLS-terminating proxy', async ({ request, baseURL }) => {
    const { cookie } = await anOperatorsSession();
    const unlocked = await request.post(UNLOCK_PATH, {
      form: { [PASSWORD_FIELD]: GATE_PASSWORD },
      headers: { cookie: `theme=dark; ${cookie}`, origin: (baseURL ?? '').replace(/^http:/, 'https:') },
      maxRedirects: 0,
    });

    expect(unlocked.status()).toBe(303);
    expect(unlocked.headers()['set-cookie']).toContain(`${COOKIE_NAME}=`);
  });
});

test.describe('the gate’s form', () => {
  const FORM_TYPE = { 'content-type': 'application/x-www-form-urlencoded' };

  test('answers a body over the limit with 413, without reading it', async ({ baseURL }) => {
    const { cookie } = await anOperatorsSession();
    const status = await answeredTo(`${baseURL}${UNLOCK_PATH}`, {
      headers: { ...FORM_TYPE, 'content-length': MB, cookie, origin: baseURL ?? '' },
      body: `${PASSWORD_FIELD}=`,
      finished: false,
    });

    expect(status).toBe(413);
  });
});

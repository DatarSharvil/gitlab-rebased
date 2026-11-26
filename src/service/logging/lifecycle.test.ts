import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROOT } from '~/rules/tree';
import { theStore } from '../serving/store';
import { EVERY_RUN } from '../testing/memoryStore';
import { A_SERVICE_ACCOUNT_TOKEN, instanceHolding, THE_INSTANCE_URL } from '../testing/serviceAccountDouble';
import { writtenLines } from '../testing/stdout';
import { repeating, serviceStarted } from './lifecycle';

vi.mock('../serving/store', async (original) => {
  const { aStore } = await import('../testing/memoryStore');
  const store = aStore();

  return { ...(await original<object>()), theStore: () => store };
});

const startedWith = (env: Record<string, string>): string => `
  const { serviceStarted } = await import('./src/service/logging/lifecycle.ts');
  serviceStarted(${JSON.stringify(env)});
  setInterval(() => undefined, 1000);
`;

const STARTED = startedWith({ REBASED_METRICS_PORT: '0' });

const starting = (source: string): ChildProcess =>
  spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', source], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'inherit'],
  });

interface Ended {
  readonly code: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly lines: Record<string, unknown>[];
}

const stopped = (signal: NodeJS.Signals): Promise<Ended> =>
  new Promise((resolve, reject) => {
    const child = starting(STARTED);
    let said = '';
    let told = false;

    child.stdout?.on('data', (chunk) => {
      said += chunk;
      if (!told && said.includes('Service started')) told = child.kill(signal);
    });
    child.on('error', reject);
    child.on('exit', (code, ended) => {
      const lines = said
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line) as Record<string, unknown>);

      resolve({ code, signal: ended, lines });
    });
  });

describe('a service told to stop', () => {
  it.each(['SIGTERM', 'SIGINT'] as const)(
    'says so on %s, and ends as a process with nobody listening for it would',
    async (signal) => {
      const { code, signal: endedBy, lines } = await stopped(signal);

      expect(lines.map(({ message }) => message)).toEqual(['Service started', 'Service stopping']);
      expect(lines[1]).toMatchObject({ severity: 'INFO', signal });
      expect({ code, endedBy }).toEqual({ code: null, endedBy: signal });
    },
    20_000,
  );
});

const aFreePort = async (): Promise<number> => {
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address() as { port: number };
  await new Promise((done) => probe.close(done));

  return port;
};

/** Node binds a host it was given by name, an address included, only after looking it up. */
const scraped = async (url: string, tries = 50): Promise<Response> =>
  fetch(url).catch(async (cause: unknown) => {
    if (tries <= 1) throw cause;
    await new Promise((later) => setTimeout(later, 20));
    return scraped(url, tries - 1);
  });

describe('a service that has started', () => {
  it('answers a scrape on the port the deployment named', async () => {
    const port = await aFreePort();
    const child = starting(startedWith({ REBASED_METRICS_PORT: String(port), HOST: '127.0.0.1' }));

    try {
      await new Promise<void>((started) =>
        child.stdout?.on('data', (chunk) => String(chunk).includes('Service started') && started()),
      );
      const answer = await scraped(`http://127.0.0.1:${port}/metrics`);

      expect(answer.status).toBe(200);
      expect(await answer.text()).toContain('# TYPE rebased_http_requests_total counter');
    } finally {
      child.kill('SIGKILL');
    }
  }, 20_000);
});

const DAY_MS = 86_400_000;

const DEPLOYED = {
  REBASED_METRICS_PORT: '0',
  REBASED_INSTANCE_URL: THE_INSTANCE_URL,
  REBASED_SERVICE_ACCOUNT_TOKEN: A_SERVICE_ACCOUNT_TOKEN,
};

describe('a service starting with a service account', () => {
  let written: Record<string, unknown>[] = [];
  const listening = process.on.bind(process);

  beforeEach(() => {
    written = writtenLines();
    // Vitest's worker keeps its own signal handling.
    vi.spyOn(process, 'on').mockImplementation(((event: string, listener: () => void) =>
      event === 'SIGTERM' || event === 'SIGINT' ? process : listening(event, listener)) as typeof process.on);
    vi.useFakeTimers({ now: new Date('2027-06-02T00:00:00Z'), toFake: ['Date', 'setInterval', 'clearInterval'] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const expiring = () => written.filter(({ message }) => message === 'Service account token expiring');

  it.each([
    ['offered', undefined, instanceHolding()],
    ['withheld', 'member of a project', instanceHolding({ projects: 1 })],
    ['withheld', 'member of a group', instanceHolding({ groups: 1 })],
    ['withheld', 'refused', { send: async () => Response.json({}, { status: 401 }) }],
  ])('says the service account is %s, and why: %s', async (offered, why, instance) => {
    await serviceStarted(DEPLOYED, instance.send);

    const line = written.find(({ message }) => message === 'Service started');

    expect([line?.service_account, line?.service_account_why_not]).toEqual([offered, why]);
  });

  it('says what the instance did where it left the service account unanswered', async () => {
    await serviceStarted(DEPLOYED, async () => new Response(null, { status: 500 }));

    expect(written.find(({ message }) => message === 'Service started')).toMatchObject({
      service_account_why_not: 'unanswered',
      service_account_detail: 'GitLab answered 500 to the token check',
    });
  });

  it('does not warn at exactly 14 days left, and warns the moment there are fewer', async () => {
    await serviceStarted(DEPLOYED, instanceHolding({ expiresAt: '2027-06-16' }).send);

    expect(expiring()).toEqual([]);

    vi.setSystemTime(new Date('2027-06-02T00:00:00.001Z'));
    await serviceStarted(DEPLOYED, instanceHolding({ expiresAt: '2027-06-16' }).send);

    expect(expiring()).toEqual([expect.objectContaining({ severity: 'WARNING', days_left: 13 })]);
  });

  it('warns once, on the day a service left running reaches 14 days left, however often it said it started', async () => {
    await serviceStarted(DEPLOYED, instanceHolding({ expiresAt: '2027-06-19' }).send);
    await serviceStarted(DEPLOYED, instanceHolding({ expiresAt: '2027-06-19' }).send);
    vi.advanceTimersByTime(3 * DAY_MS);

    expect(expiring()).toEqual([]);

    vi.advanceTimersByTime(DAY_MS);

    expect(expiring()).toEqual([expect.objectContaining({ days_left: 13 })]);

    vi.advanceTimersByTime(10 * DAY_MS);

    expect(expiring()).toHaveLength(1);
  });

  it('starts letting go of the sessions whose lifetime has passed', async () => {
    const started = Date.now();
    const lapsed = await theStore().open({ accessToken: 'a-token', expiresAt: started });

    await serviceStarted(DEPLOYED, instanceHolding().send);

    await vi.waitFor(async () => expect(await theStore().held(lapsed, started - 1)).toBeUndefined());
  });

  it('starts forgetting the server runs 30 days after they ended', async () => {
    const ended = (id: string, ago: number) => {
      const endedAt = Date.now() - ago;

      return theStore().keep({ id, username: 'alice', year: '2026', instanceUrl: THE_INSTANCE_URL, startedAt: new Date(endedAt).toISOString(), sets: 0, endedAt: new Date(endedAt).toISOString() }); // biome-ignore format: one run a line
    };

    await ended('forgotten', 30 * DAY_MS + 1);
    await ended('kept', 30 * DAY_MS - 1);
    await serviceStarted(DEPLOYED, instanceHolding().send);

    await vi.waitFor(async () => expect((await theStore().runs(EVERY_RUN)).map(({ id }) => id)).toEqual(['kept']));
  });

  it('does not warn of a token that never expires', async () => {
    await serviceStarted(DEPLOYED, instanceHolding({ expiresAt: null }).send);
    vi.advanceTimersByTime(400 * DAY_MS);

    expect(expiring()).toEqual([]);
  });
});

describe('a chore the service repeats', () => {
  const EVERY_MS = 60_000;
  let written: Record<string, unknown>[] = [];

  beforeEach(() => {
    written = writtenLines();
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] });
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('runs at once, and again each interval while the last has not answered', async () => {
    const chore = vi.fn(() => new Promise(() => undefined));

    void repeating(EVERY_MS, chore);
    await vi.advanceTimersByTimeAsync(2 * EVERY_MS);

    expect(chore).toHaveBeenCalledTimes(3);
  });

  it('runs again an interval after the store failed it, which is written once', async () => {
    const chore = vi.fn(() => Promise.reject(new Error('the store went away')));

    await repeating(EVERY_MS, chore);
    await vi.advanceTimersByTimeAsync(EVERY_MS);

    expect(chore).toHaveBeenCalledTimes(2);
    expect(written.map(({ message }) => message)).toEqual(['Store stopped answering']);
  });

  it('runs on a timer that keeps no process alive', async () => {
    const unref = vi.fn();
    vi.spyOn(globalThis, 'setTimeout').mockReturnValue({ unref } as unknown as NodeJS.Timeout);

    await repeating(EVERY_MS, async () => undefined);

    expect(unref).toHaveBeenCalledOnce();
  });
});

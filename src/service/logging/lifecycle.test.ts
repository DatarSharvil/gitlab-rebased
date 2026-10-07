import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROOT } from '~/rules/tree';
import { runsForgotten } from '../running/forgetting';
import { sessionsLapsed } from '../session/lapsing';
import { A_SERVICE_ACCOUNT_TOKEN, instanceHolding, THE_INSTANCE_URL } from '../testing/serviceAccountDouble';
import { writtenLines } from '../testing/stdout';
import { serviceStarted } from './lifecycle';

vi.mock('../session/lapsing', () => ({ sessionsLapsed: vi.fn(async () => undefined) }));
vi.mock('../running/forgetting', () => ({ runsForgotten: vi.fn(async () => undefined) }));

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

  it('says the browser gather is on where REBASED_BROWSER_GATHER is exactly on, and off otherwise', async () => {
    for (const set of ['on', 'yes']) {
      await serviceStarted({ ...DEPLOYED, REBASED_BROWSER_GATHER: set }, instanceHolding().send);
    }

    const said = written.filter(({ message }) => message === 'Service started').map((line) => line.browser_gather);

    expect(said).toEqual(['on', 'off']);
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
    vi.mocked(sessionsLapsed).mockClear();
    await serviceStarted(DEPLOYED, instanceHolding().send);

    expect(sessionsLapsed).toHaveBeenCalledOnce();
  });

  it('starts forgetting the server runs past how long one is kept', async () => {
    vi.mocked(runsForgotten).mockClear();
    await serviceStarted(DEPLOYED, instanceHolding().send);

    expect(runsForgotten).toHaveBeenCalledOnce();
  });

  it('does not warn of a token that never expires', async () => {
    await serviceStarted(DEPLOYED, instanceHolding({ expiresAt: null }).send);
    vi.advanceTimersByTime(400 * DAY_MS);

    expect(expiring()).toEqual([]);
  });
});

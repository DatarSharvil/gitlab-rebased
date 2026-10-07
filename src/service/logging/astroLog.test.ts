import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROOT } from '~/rules/tree';
import { aSessionKey } from '../testing/sealingDouble';
import { writtenLines } from '../testing/stdout';
import astroLog from './astroLog';

let written: Record<string, unknown>[] = [];

let heardAfter: Record<string, number> = {};

const listening = process.on.bind(process);

beforeEach(() => {
  written = writtenLines();
  heardAfter = {};
  // Vitest's worker keeps its own signal handling; a stop is asserted in a child process.
  vi.spyOn(process, 'on').mockImplementation(((event: string, listener: () => void) => {
    if (event !== 'SIGTERM' && event !== 'SIGINT') return listening(event, listener);
    heardAfter[event] = written.length;
    return process;
  }) as typeof process.on);
  vi.stubEnv('REBASED_INSTANCE_URL', '');
  vi.stubEnv('REBASED_OAUTH_CLIENT_ID', '');
  vi.stubEnv('REBASED_SESSION_KEY', '');
  vi.stubEnv('REBASED_GATE_PASSWORD', '');
  vi.stubEnv('REBASED_METRICS_PORT', '0');
  vi.stubEnv('REBASED_PUBLISH_CHECK', '');
  vi.stubEnv('REBASED_SERVICE_ACCOUNT_TOKEN', '');
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

type Level = 'debug' | 'info' | 'warn' | 'error';

const saying = (level: Level, message: string): void =>
  astroLog().write({ label: 'adapter', level, message, newLine: true });

const settled = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

const said = (level: Level, message: string): Record<string, unknown> => {
  saying(level, message);

  expect(written).toHaveLength(1);

  return written[0];
};

const startedOn = async (message: string): Promise<Record<string, unknown>> => {
  saying('info', message);
  await settled();

  expect(written).toHaveLength(1);

  return written[0];
};

const LISTENING = 'Server listening on \n  local: http://localhost:4321 \t\n  network: http://10.0.0.2:4321\n';

describe("Astro's own lines", () => {
  it('are written as one event at the severity Astro gave them, where they are a warning or an error', () => {
    expect(said('warn', 'Something Astro warns of')).toMatchObject({
      severity: 'WARNING',
      message: 'Astro reported',
      astro_said: 'Something Astro warns of',
      correlation_id: expect.any(String),
    });
    written.length = 0;
    expect(said('error', 'Could not render')).toMatchObject({ severity: 'ERROR', message: 'Astro reported' });
  });

  it.each([
    ['info', 'Enabling sessions with filesystem storage'],
    ['debug', 'RouteData'],
  ] as const)('are not written where they are %s, which is narration', (level, message) => {
    saying(level, message);

    expect(written).toEqual([]);
  });

  it('lose the colours a terminal would have drawn', () => {
    expect(said('error', '\u001b[31mCould not render\u001b[39m').astro_said).toBe('Could not render');
  });

  it.each([
    ['a path it could not render', 'Could not render /dmeister93/2025?to=%2Fsomebody-else'],
    [
      'an address it was rendering when a promise went unhandled',
      'Unhandled rejection while rendering https://rebased.example.com/dmeister93/2025?a=1\nError: boom\n    at x',
    ],
  ])('name no subject and no query string in %s', (_case, message) => {
    expect(JSON.stringify(said('error', message))).not.toMatch(/dmeister93|somebody-else|\?/);
  });

  it('keep the stack they carry, an operator having nothing else to go on', () => {
    const { astro_said } = said(
      'error',
      'Could not render /a/b\nError: boom\n    at render (file:///app/entry.mjs:1:2)',
    );

    expect(astro_said).toContain('at render (file:///app/entry.mjs:1:2)');
  });
});

describe('the line saying the server is listening', () => {
  it('is worded as the adapter this service is built with words it', async () => {
    const adapter = readFileSync(join(ROOT, 'node_modules/@astrojs/node/dist/log-listening-on.js'), 'utf8');

    for (const [, worded] of adapter.matchAll(/logger\.info\(\s*`([^`$]*)/g)) {
      saying('info', worded);
    }
    await settled();

    expect(written.map(({ message }) => message)).toEqual(['Service started', 'Service started']);
  });

  it('is written as the service having started, and not as the address it listens on', async () => {
    expect(await startedOn(LISTENING)).toEqual({
      time: expect.any(String),
      severity: 'INFO',
      message: 'Service started',
      sign_in: 'withheld',
      sign_in_why_not: 'Set REBASED_INSTANCE_URL and REBASED_OAUTH_CLIENT_ID for one.',
      gate: 'off',
      publish_check: 'off',
      browser_gather: 'off',
      service_account: 'withheld',
      service_account_why_not: 'no token',
      correlation_id: expect.any(String),
    });
  });

  it('is written once a stop is listened for, so a stop sent on reading it is never missed', async () => {
    saying('info', LISTENING);
    await settled();

    expect(heardAfter).toEqual({ SIGTERM: 0, SIGINT: 0 });
    expect(written.map(({ message }) => message)).toEqual(['Service started']);
  });

  it('says sign-in is offered and the gate is on, where the deployment set both', async () => {
    vi.stubEnv('REBASED_INSTANCE_URL', 'https://gitlab.example.com');
    vi.stubEnv('REBASED_OAUTH_CLIENT_ID', 'an-application-id');
    vi.stubEnv('REBASED_SESSION_KEY', aSessionKey());
    vi.stubEnv('REBASED_GATE_PASSWORD', 'a-password-long-enough-to-be-a-gate');

    expect(await startedOn(LISTENING)).toMatchObject({ sign_in: 'offered', gate: 'on' });
    expect(written[0]).not.toHaveProperty('sign_in_why_not');
  });

  it.each([
    ['on', 'on'],
    ['off', ''],
    ['off', 'yes'],
  ])('logs at start whether publishes are checked: %s where REBASED_PUBLISH_CHECK is "%s"', async (checked, set) => {
    vi.stubEnv('REBASED_PUBLISH_CHECK', set);

    expect(await startedOn(LISTENING)).toMatchObject({ publish_check: checked });
  });

  it('says why neither is what was meant, where a variable holds something unusable', async () => {
    vi.stubEnv('REBASED_INSTANCE_URL', 'gitlab.example.com');
    vi.stubEnv('REBASED_OAUTH_CLIENT_ID', 'an-application-id');
    vi.stubEnv('REBASED_GATE_PASSWORD', 'too-short');

    const line = await startedOn(LISTENING);

    expect(line).toMatchObject({ sign_in: 'withheld', gate: 'refused' });
    expect(line.sign_in_why_not).toContain('REBASED_INSTANCE_URL');
    expect(line.gate_why_not).toContain('REBASED_GATE_PASSWORD');
  });

  it('names the variable and not the path or query of the address it was set to', async () => {
    vi.stubEnv('REBASED_INSTANCE_URL', 'https://gitlab.example.com/dmeister93?private_token=a-secret');
    vi.stubEnv('REBASED_OAUTH_CLIENT_ID', 'an-application-id');

    const { sign_in_why_not } = await startedOn(LISTENING);

    expect(sign_in_why_not).toContain('REBASED_INSTANCE_URL');
    expect(sign_in_why_not).not.toMatch(/dmeister93|a-secret|\?/);
  });
});

import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { describe, expect, it } from 'vitest';
import { ROOT } from '~/rules/tree';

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

describe('a service that has started', () => {
  it('answers a scrape on the port the deployment named', async () => {
    const port = await aFreePort();
    const child = starting(startedWith({ REBASED_METRICS_PORT: String(port), HOST: '127.0.0.1' }));

    try {
      await new Promise<void>((started) =>
        child.stdout?.on('data', (chunk) => String(chunk).includes('Service started') && started()),
      );
      const answer = await fetch(`http://127.0.0.1:${port}/metrics`);

      expect(answer.status).toBe(200);
      expect(await answer.text()).toContain('# TYPE rebased_http_requests_total counter');
    } finally {
      child.kill('SIGKILL');
    }
  }, 20_000);
});

import { spawn } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { ROOT } from '~/rules/tree';

const STARTED = `
  const { serviceStarted } = await import('./src/service/logging/lifecycle.ts');
  serviceStarted({});
  setInterval(() => undefined, 1000);
`;

interface Ended {
  readonly code: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly lines: Record<string, unknown>[];
}

const stopped = (signal: NodeJS.Signals): Promise<Ended> =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', STARTED], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    let said = '';
    let told = false;

    child.stdout.on('data', (chunk) => {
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

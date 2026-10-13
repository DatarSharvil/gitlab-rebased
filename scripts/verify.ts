import { spawn } from 'node:child_process';
import type { Readable } from 'node:stream';

const STEPS: readonly (readonly string[])[] = [
  ['fixtures:generate', '--includePrivate', '-y', '2026'],
  ['lint'],
  ['test', '--coverage'],
  ['compile:cli'],
  ['astro', 'sync'],
  ['compile:vue'],
  ['compile:astro'],
  ['astro:build'],
  ['service:build'],
  ['test:smoke'],
  ['test:screenshots'],
];

const TAIL_LINES = 200;

const verbose = process.argv.includes('--verbose');

const say = (line: string): void => void process.stdout.write(`${line}\n`);

type Finished = { readonly status: number; readonly tail: readonly string[] };

const ran = (step: readonly string[]): Promise<Finished> =>
  new Promise((resolve, reject) => {
    const child = spawn('pnpm', [...step], {
      shell: false,
      stdio: verbose ? 'inherit' : ['inherit', 'pipe', 'pipe'],
    });
    const tail: string[] = [];

    const keep = (line: string): void => {
      tail.push(line);
      if (tail.length > TAIL_LINES) tail.shift();
    };

    const collect = (stream: Readable | null): void => {
      // One buffer in arrival order, but a partial line per stream: a shared one splices them.
      let held = '';
      stream?.on('data', (chunk: Buffer) => {
        const lines = (held + chunk.toString()).split('\n');
        held = lines.pop() ?? '';
        for (const line of lines) keep(line);
      });
      stream?.on('end', () => {
        if (held !== '') keep(held);
      });
    };

    collect(child.stdout);
    collect(child.stderr);
    child.on('error', reject);
    child.on('close', (status) => resolve({ status: status ?? 1, tail }));
  });

for (const step of STEPS) {
  const name = step.join(' ');
  say(`▶ ${name}`);

  const started = Date.now();
  const { status, tail } = await ran(step).catch((error: Error) => {
    say(`✗ ${name}`);
    say(error.message);
    process.exit(1);
  });

  if (status === 0) {
    say(`✓ ${name} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
    continue;
  }

  say(`✗ ${name}`);
  if (!verbose) say(tail.join('\n'));
  say(`rerun: pnpm ${name}`);
  process.exit(status);
}

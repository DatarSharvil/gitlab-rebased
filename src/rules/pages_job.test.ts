import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ROOT } from './tree';

let shimDir = '';

beforeAll(() => {
  shimDir = mkdtempSync(join(tmpdir(), 'rebased-pnpm-'));
  const shim = join(shimDir, 'pnpm');
  writeFileSync(shim, '#!/bin/sh\nfor a in "$@"; do printf \'%s\\0\' "$a"; done\n');
  chmodSync(shim, 0o755);
});

afterAll(() => {
  if (shimDir) rmSync(shimDir, { recursive: true, force: true });
});

async function cliRunStep(): Promise<string> {
  const ci = await readFile(join(ROOT, '.gitlab-ci.yml'), 'utf8');
  const pagesJob = ci.split(/^pages:$/m)[1] ?? '';
  const step = pagesJob
    .split('\n')
    .map((line) => line.replace(/^\s*-\s*/, '').trim())
    .find((line) => line.startsWith('pnpm cli:run'));

  if (!step) throw new Error('the pages job has no `pnpm cli:run` step');
  return step;
}

/**
 * Runs the pipeline's own step with `pnpm` replaced by a printer. Asserting on argv rather than on
 * the YAML text is what catches an unquoted expansion, where an empty value makes one flag consume
 * the next.
 */
function argvFrom(step: string, env: Record<string, string>): string[] {
  const result = spawnSync('sh', ['-c', step], {
    env: { PATH: `${shimDir}:${process.env.PATH}`, ...env },
    encoding: 'utf8',
  });

  return result.stdout.split('\0').slice(0, -1);
}

const flagValue = (argv: string[], ...flags: string[]): string | undefined => {
  const at = argv.findIndex((arg) => flags.includes(arg));
  return at === -1 ? undefined : argv[at + 1];
};

/** A flag the shell left without a value, which commander then takes the next flag to be. */
const consumingNextFlag = (argv: string[]): string[] =>
  argv.filter((arg, at) => arg.startsWith('-') && argv[at + 1]?.startsWith('-'));

describe('the pages job', () => {
  it('reports on the instance it runs on', async () => {
    const argv = argvFrom(await cliRunStep(), {
      CI_SERVER_URL: 'https://gitlab.example.com',
      GITLAB_USER_LOGIN: 'alice',
    });

    expect(flagValue(argv, '-i', '--instanceUrl')).toBe('https://gitlab.example.com');
  });

  it('gives every flag its own value when the instance URL is empty', async () => {
    const argv = argvFrom(await cliRunStep(), { CI_SERVER_URL: '', GITLAB_USER_LOGIN: 'alice' });

    // An absence check passes an argv the shim never printed, so pin that the step ran.
    expect(flagValue(argv, '-u', '--username')).toBe('alice');
    // The shell drops an unquoted empty word, and commander then reads the next flag as this
    // flag's value. Asserting on the username instead passes: the argv is only wrong to commander.
    expect(consumingNextFlag(argv)).toEqual([]);
  });

  // It passes a detector that matches nothing too: this is the argv an unquoted empty value leaves.
  it.each([
    ['a flag the value went missing from', ['-i', '-u', 'alice'], ['-i']],
    ['none where every flag got one', ['-i', 'https://gitlab.example.com', '-u', 'alice'], []],
  ])('finds %s', (_case, argv, expected) => {
    expect(consumingNextFlag(argv)).toEqual(expected);
  });
});

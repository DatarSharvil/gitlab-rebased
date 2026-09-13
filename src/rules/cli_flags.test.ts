import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { ROOT } from './tree';

const run = promisify(execFile);

const MAIN = 'src/cli/main.ts';
const GENERATE = 'src/cli/fixtures/generate.ts';

// Commander adds these two. doc/CLI.md documents what this repo chose to offer.
const BUILT_IN = ['-V, --version', '-h, --help'];

const cliDoc = () => readFile(join(ROOT, 'doc', 'CLI.md'), 'utf8');

/**
 * Asks the CLI rather than reading its source: commander is what the user meets, and a flag can
 * reach the help from a default, a subcommand or a later `.option` call as easily as from the list.
 */
const offeredFlags = async (): Promise<string[]> => {
  const { stdout } = await run('pnpm', ['exec', 'tsx', MAIN, '--help']);
  const options = stdout.split(/^Options:$/m)[1] ?? '';

  return [...options.matchAll(/^\s+((?:-\w, )?--[\w-]+)/gm)]
    .map(([, flag]) => flag)
    .filter((flag) => !BUILT_IN.includes(flag))
    .sort();
};

// The short half is optional on both sides, or a long-only flag is invisible to each of them and
// the two agree about it by never seeing it.
const documentedFlags = (doc: string): string[] =>
  [...doc.matchAll(/^- `((?:-\w, )?--[\w-]+)`/gm)].map(([, flag]) => flag).sort();

const synopsis = (doc: string): string => {
  const line = doc.split('\n').find((text) => text.startsWith('pnpm run cli:run'));

  if (!line) throw new Error('doc/CLI.md has no `pnpm run cli:run` line to read a synopsis from');
  return line;
};

// The lookbehind is what keeps `--year` out of it, rather than reading as a `-y` with a `-` before.
const shortFlagsIn = (text: string): string[] =>
  [...new Set([...text.matchAll(/(?<![-\w])-([a-zA-Z])\b/g)].map(([, letter]) => `-${letter}`))].sort();

describe('the flags doc/CLI.md documents', () => {
  it('are the flags the CLI offers', async () => {
    expect(documentedFlags(await cliDoc())).toEqual(await offeredFlags());
  });

  it('are the flags its usage synopsis names, so the two halves of the page agree', async () => {
    const doc = await cliDoc();

    expect(shortFlagsIn(synopsis(doc))).toEqual(shortFlagsIn(documentedFlags(doc).join(' ')));
  });
});

// Every command that writes the published directory, each with whatever it insists on being told
// before it will look at a flag it does not know.
const WRITES_THE_SITE: [string, string[]][] = [
  [MAIN, ['-u', 'someone']],
  [GENERATE, ['-u', 'someone']],
  ['src/cli/tape/record.ts', ['-u', 'someone']],
  ['src/cli/tape/replay.ts', ['--tape', 'somewhere.json']],
];

/**
 * The site reads one directory and cannot be pointed at another. A flag that moved the run
 * elsewhere left the CLI succeeding and the build then failing on the files it had just written,
 * naming the directory the CLI had been told not to write to.
 */
describe('the output directory', () => {
  it.each(WRITES_THE_SITE)('cannot be moved from the command line of %s', async (entry, required) => {
    const failure = await run('pnpm', ['exec', 'tsx', entry, ...required, '-o', 'somewhere']).catch((error) => error);

    expect(failure.code).toBe(1);
    expect(failure.stderr).toMatch(/unknown option/);
  });
});

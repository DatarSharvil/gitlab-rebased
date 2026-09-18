import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { documents, ROOT } from './tree';

const FENCE = /^```(\S*)/;
const A_SHELL = ['', 'sh', 'bash'];

const A_COMMAND = /^pnpm\s+(\S+)(?:\s+(\S+))?/;

const BUILT_IN = ['install', 'exec', 'add', 'remove', 'dlx', 'vitest', 'astro', 'run'];

const scripts = (): Set<string> =>
  new Set(Object.keys(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts ?? {}));

const namedIn = (source: string): { line: number; script: string }[] => {
  const found: { line: number; script: string }[] = [];
  let holding: string | undefined;

  source.split('\n').forEach((text, index) => {
    const fence = FENCE.exec(text);

    if (fence) {
      holding = holding === undefined ? fence[1] : undefined;
      return;
    }
    if (holding === undefined || !A_SHELL.includes(holding)) return;

    const command = A_COMMAND.exec(text);
    if (!command) return;

    const script = command[1] === 'run' ? command[2] : command[1];
    if (script === undefined || BUILT_IN.includes(script)) return;

    found.push({ line: index + 1, script });
  });

  return found;
};

const missing = (): string[] => {
  const declared = scripts();

  return documents().flatMap(({ name, source }) =>
    namedIn(source)
      .filter(({ script }) => !declared.has(script))
      .map(({ line, script }) => `${name}:${line}: ${script}`),
  );
};

describe('a pnpm command a document offers to be pasted', () => {
  it('names a script package.json has, so a rename cannot leave one that fails on its first line', () => {
    expect(
      missing(),
      'A document runs a pnpm script that does not exist: add the script to package.json or fix the command in the document.', // prettier-ignore
    ).toEqual([]);
  });

  it('was read off every document a person wrote here, against the whole script list', () => {
    const read = documents().flatMap(({ name, source }) => namedIn(source).map(({ script }) => `${name} ${script}`));

    expect(read).toContain('AGENTS.md verify');
    expect(read).toContain('CONTRIBUTING.md fixtures:generate');
    expect(read).toContain('doc/CLI.md cli:run');
    expect(scripts()).toContain('map:generate');
  });

  describe('the detector, on both sides of each distinction', () => {
    it.each([
      ['a script in a shell block', '```sh\npnpm verify\n```', ['verify']],
      ['one in a bash block', '```bash\npnpm install\npnpm astro:dev\n```', ['astro:dev']],
      ['one in a block that names no language', '```\npnpm map:generate\n```', ['map:generate']],
      ['the script after run, not run itself', '```sh\npnpm run cli:run -- -u someone\n```', ['cli:run']],
      ['the first command only, the rest being ruled on where it is written', '```sh\npnpm astro sync && pnpm compile:vue\n```', []], // prettier-ignore
      ['not one in a block of another language', '```mermaid\npnpm nonsense\n```', []],
      ['not one outside a block at all', 'Run `pnpm nonsense` first.', []],
      ['not a verb of pnpm’s own', '```sh\npnpm exec playwright install chromium\npnpm dlx knip\n```', []],
      ['not a command of something else that names pnpm', '```sh\ndocker run rebased pnpm nonsense\n```', []],
    ])('finds %s', (_case, block, expected) => {
      expect(namedIn(block).map(({ script }) => script)).toEqual(expected);
    });
  });
});

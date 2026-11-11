import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { documents, ROOT, scripts } from './tree';

const FENCE = /^```(\S*)/;
const A_SHELL = ['', 'sh', 'bash'];

const A_COMMAND = /^pnpm\s+(\S+)(?:\s+(\S+))?/;
const A_TASK_COMMAND = /^mise\s+run\s+(\S+)/;
const A_TASK = /^\[tasks\.([^\]]+)\]/gm;

const BUILT_IN = ['install', 'exec', 'add', 'remove', 'dlx', 'vitest', 'astro', 'run'];

const namedIn = (source: string, command: RegExp): { line: number; script: string }[] => {
  const found: { line: number; script: string }[] = [];
  let holding: string | undefined;

  source.split('\n').forEach((text, index) => {
    const fence = FENCE.exec(text);

    if (fence) {
      holding = holding === undefined ? fence[1] : undefined;
      return;
    }
    if (holding === undefined || !A_SHELL.includes(holding)) return;

    const named = command.exec(text);
    if (!named) return;

    const script = named[1] === 'run' ? named[2] : named[1];
    if (script === undefined || BUILT_IN.includes(script)) return;

    found.push({ line: index + 1, script });
  });

  return found;
};

const missing = (command: RegExp, declared: ReadonlySet<string>): string[] =>
  documents().flatMap(({ name, source }) =>
    namedIn(source, command)
      .filter(({ script }) => !declared.has(script))
      .map(({ line, script }) => `${name}:${line}: ${script}`),
  );

const tasks = (): ReadonlySet<string> =>
  new Set([...readFileSync(join(ROOT, 'mise.toml'), 'utf8').matchAll(A_TASK)].map(([, task]) => task));

describe('a pnpm command a document offers to be pasted', () => {
  it('is read in every project skill as in the docs, since a skill runs its commands unread', () => {
    expect(documents().map(({ name }) => name)).toContain('.claude/skills/preview/SKILL.md');
  });

  it('names a script package.json has, so a rename cannot leave one that fails on its first line', () => {
    expect(documents().length).toBeGreaterThan(5);
    expect(
      missing(A_COMMAND, new Set(Object.keys(scripts()))),
      'A document runs a pnpm script that does not exist: add the script to package.json or fix the command in the document.',
    ).toEqual([]);
  });
});

describe('a mise task a document offers to be pasted', () => {
  it('names a task mise.toml declares, so a rename cannot leave one that fails on its first line', () => {
    expect(
      missing(A_TASK_COMMAND, tasks()),
      'A document runs a mise task that does not exist: add the task to mise.toml or fix the command in the document.',
    ).toEqual([]);
  });
});

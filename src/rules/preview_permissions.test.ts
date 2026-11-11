import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT, scripts } from './tree';

const SETTINGS = '.claude/settings.json';
const SKILL = '.claude/skills/preview/SKILL.md';

const read = (file: string): string => readFileSync(join(ROOT, file), 'utf8');

const allowed = (): string[] =>
  existsSync(join(ROOT, SETTINGS))
    ? (JSON.parse(read(SETTINGS)).permissions?.allow ?? [])
        .map((rule: string) => /^Bash\((.+)\)$/.exec(rule)?.[1])
        .filter((command: string | undefined) => command !== undefined)
    : [];

const asPattern = (rule: string): RegExp =>
  new RegExp(`^${rule.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);

const A_PLACEHOLDER = /<[^>]+>|…|\[[^\]]+\]/g;

/** Every command the skill offers: its shell fences' lines, and inline code that starts with a tool. */
const offeredBy = (source: string): string[] => {
  const fenced = [...source.matchAll(/^```(?:sh|bash)?\n([\s\S]*?)^```/gm)].flatMap(([, body]) =>
    body.split('\n').map((line) => line.replace(/\s+#.*$/, '').trim()),
  );
  const inline = [...source.matchAll(/`((?:mise|pnpm|open) [^`]+)`/g)].map(([, command]) => command);

  return [...fenced, ...inline].filter((command) => command !== '');
};

const example = (command: string): string => command.replace(A_PLACEHOLDER, 'x').replace(/\s+/g, ' ').trim();

const TASKS = new Set([...read('mise.toml').matchAll(/^\[tasks\.([\w:-]+)\]$/gm)].map(([, name]) => name));

/** What a preview never needs: anything that publishes, writes to GitLab, forces past a guard or runs a gate. */
const UNSAFE =
  /\bpush\b|--force\b|\s-f\b|\bverify\b|glab (?!mr (?:view|list)\b)|\bgit (?!fetch|worktree list|status|log)/;

describe(`what ${SETTINGS} lets Claude Code run unasked`, () => {
  it('covers every command the preview skill runs, so a designer is asked about none of them', () => {
    const rules = allowed().map(asPattern);

    expect(
      offeredBy(read(SKILL))
        .map(example)
        .filter((command) => !rules.some((rule) => rule.test(command))),
      `Allow the command in ${SETTINGS}, or take it out of ${SKILL}.`,
    ).toEqual([]);
  });

  it('names only a pnpm script or mise task that exists', () => {
    const declared = new Set(Object.keys(scripts()));
    const stale = allowed().filter((command) => {
      const script = /\bpnpm ([\w:-]+)/.exec(command)?.[1];
      const task = /\bmise (?:-C \S+ )?run ([\w:-]+)/.exec(command)?.[1];

      return (
        (script !== undefined && !['exec', 'install'].includes(script) && !declared.has(script)) ||
        (task !== undefined && !TASKS.has(task))
      );
    });

    expect(stale, 'Rename the command in the allowlist to the script or task it was renamed to.').toEqual([]);
  });

  it('stays to dev servers and reads', () => {
    expect(
      allowed().filter((command) => UNSAFE.test(command)),
      'A command that pushes, writes through glab, forces, or runs a verify gate is one to be asked about each time.',
    ).toEqual([]);
  });

  it.each([
    ['a push', 'git push origin', true],
    ['a gate', 'pnpm verify', true],
    ['a forced overwrite', 'pnpm fixtures:generate --force', true],
    ['a glab write', 'glab mr note *', true],
    ['a glab read', 'glab mr view *', false],
    ['a fetch', 'git fetch origin main', false],
  ])('finds %s', (_case, command, expected) => {
    expect(UNSAFE.test(command)).toBe(expected);
  });
});

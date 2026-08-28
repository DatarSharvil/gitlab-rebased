import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { parseYear } from './config';

const run = promisify(execFile);

describe('parseYear', () => {
  it('accepts a four-digit year and returns it as a number', () => {
    expect(parseYear('2026')).toBe(2026);
  });

  it('trims, because a CI/CD variable often carries whitespace', () => {
    expect(parseYear(' 2026 ')).toBe(2026);
  });

  it('falls back to the current year when the value is empty, which is what CI passes when GITLAB_YEAR is unset', () => {
    expect(parseYear('')).toBe(new Date().getFullYear());
    expect(parseYear('   ')).toBe(new Date().getFullYear());
  });

  it('rejects a value that is not a number at all', () => {
    expect(() => parseYear('banana')).toThrow(/four-digit year/);
    expect(() => parseYear('$YEAR')).toThrow(/four-digit year/);
    expect(() => parseYear('2026abc')).toThrow(/four-digit year/);
  });

  // Date.UTC maps 0-99 onto 1900-1999, so these throw nothing downstream: they publish a
  // wrapped for the wrong year. Number.isFinite accepts every one of them.
  it.each(['25', '0', '99', '0025', '0099', '0000', '2026.7', '1e3', '0x7ea', '-2026', ' 2026 2027'])(
    'rejects %j, which Date.UTC would silently accept as some other year',
    (raw) => {
      expect(() => parseYear(raw)).toThrow(/four-digit year/);
    },
  );

  it('rejects digits that are not ASCII, which Number would still coerce', () => {
    expect(() => parseYear('٢٠٢٦')).toThrow(/four-digit year/);
  });

  it('names the CI/CD variable when given one, since a CI user never sees the flag', () => {
    expect(() => parseYear('banana', 'GITLAB_YEAR')).toThrow(/GITLAB_YEAR/);
    expect(() => parseYear('banana')).not.toThrow(/GITLAB_YEAR/);
  });
});

// parseYear is only worth having if both commands call it. A unit test on the function alone
// stays green while a call site goes back to accepting anything.
describe('the CLIs reject a bad year before doing any work', () => {
  it.each([
    ['src/node/main.ts', ['-u', 'someone', '-y', '25']],
    ['src/node/fixtures/generate.ts', ['-y', '25']],
  ])('%s exits non-zero and says what a year is', async (entry, args) => {
    const failure = await run('pnpm', ['exec', 'tsx', entry, ...args]).catch((error) => error);

    expect(failure.code).toBe(1);
    expect(failure.stderr).toMatch(/--year/);
    expect(failure.stderr).toMatch(/four-digit year/);
  });

  it('main.ts fails before it asks for a token, so the year is checked before any network call', async () => {
    const failure = await run('pnpm', ['exec', 'tsx', 'src/node/main.ts', '-u', 'someone', '-y', 'banana'], {
      env: { ...process.env, GITLAB_TOKEN: '' },
    }).catch((error) => error);

    expect(failure.stderr).toMatch(/four-digit year/);
    expect(failure.stderr).not.toMatch(/token is required/);
  });
});

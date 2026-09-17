import { mkdtempSync, rmSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOT_ENV, readFromDotEnv, saveToDotEnv } from './dot_env';
import type { Logger } from './logger';

const SILENT = { info: () => {}, success: () => {} } as unknown as Logger;

const RUN = { instanceUrl: 'https://gitlab.example.com', username: 'Alice', year: 2026, publicOnly: false };

/** The writer resolves against the working directory, so that is what points it at a file here. */
const inSandbox = async (assert: (sandbox: string) => Promise<void>): Promise<void> => {
  const cwd = process.cwd();
  const sandbox = mkdtempSync(join(tmpdir(), 'rebased-dot-env-'));

  try {
    process.chdir(sandbox);
    await assert(sandbox);
  } finally {
    process.chdir(cwd);
    rmSync(sandbox, { recursive: true, force: true });
  }
};

describe('what a run records beside its report', () => {
  // The two halves name the same keys in the same file and are held apart by nothing else: a
  // reader spelling one differently reads `undefined` and says nothing about why.
  it('is read back as the run wrote it', async () => {
    await inSandbox(async () => {
      const before = new Date().toISOString();
      await saveToDotEnv(RUN, SILENT);

      const recorded = await readFromDotEnv();
      expect(recorded).toEqual({
        instanceUrl: RUN.instanceUrl,
        username: RUN.username,
        year: String(RUN.year),
        gatheredAt: expect.any(String),
        tokenOwner: 'subject',
      });
      expect(Date.parse(recorded.gatheredAt ?? '')).toBeGreaterThanOrEqual(Date.parse(before));
    });
  });

  // The store renders a report gathered by a token that was not the subject's differently from one
  // whose private half was empty, and nothing but this says which a report is.
  it('says whose token the run held, which is the one thing here no page inlines', async () => {
    await inSandbox(async () => {
      await saveToDotEnv({ ...RUN, publicOnly: true }, SILENT);

      expect((await readFromDotEnv()).tokenOwner).toBe('other');
    });
  });

  it('is nothing at all for a key the file does not carry', async () => {
    await inSandbox(async (sandbox) => {
      await writeFile(join(sandbox, DOT_ENV), 'PUBLIC_GITLAB_YEAR=2026\n');

      expect(await readFromDotEnv()).toEqual({
        instanceUrl: undefined,
        username: undefined,
        year: '2026',
        gatheredAt: undefined,
        tokenOwner: undefined,
      });
    });
  });

  it('is read out of the file it is asked for, wherever that is', async () => {
    await inSandbox(async (sandbox) => {
      const elsewhere = join(sandbox, 'another.env');
      await writeFile(elsewhere, 'PUBLIC_GITLAB_USERNAME=bob\n');

      expect((await readFromDotEnv(elsewhere)).username).toBe('bob');
    });
  });

  it('fails where there is no such file, rather than reading as a run that recorded nothing', async () => {
    await inSandbox(async (sandbox) => {
      await expect(readFromDotEnv(join(sandbox, 'absent.env'))).rejects.toThrow();
    });
  });
});

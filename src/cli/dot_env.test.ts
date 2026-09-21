import { mkdtempSync, rmSync } from 'node:fs';
import { chmod, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOT_ENV, readFromDotEnv, saveToDotEnv } from './dot_env';
import type { Logger } from './run/logger';

const SILENT = { info: () => {}, success: () => {} } as unknown as Logger;

const RUN = { instanceUrl: 'https://gitlab.example.com', username: 'Alice', year: 2026, publicOnly: false };

const PERMISSIONS_APPLY = process.getuid?.() !== 0;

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

  it('says whose token the run held, which is the one thing here no page inlines', async () => {
    await inSandbox(async () => {
      await saveToDotEnv({ ...RUN, publicOnly: true }, SILENT);

      expect((await readFromDotEnv()).tokenOwner).toBe('other');
    });
  });

  // The same file holds how a checkout reaches its store and signs in, which no run is asked about.
  it('leaves a key the run does not record where it found it, rather than wiping the file', async () => {
    await inSandbox(async (sandbox) => {
      await writeFile(
        join(sandbox, DOT_ENV),
        '# how this checkout reaches its store\nREBASED_DATABASE_URL=postgres://rebased@localhost/rebased\n',
      );

      await saveToDotEnv(RUN, SILENT);

      const written = await readFile(join(sandbox, DOT_ENV), 'utf8');
      expect(written).toContain('REBASED_DATABASE_URL=postgres://rebased@localhost/rebased');
      expect(written).toContain('# how this checkout reaches its store');
      expect((await readFromDotEnv()).username).toBe(RUN.username);
    });
  });

  it.runIf(PERMISSIONS_APPLY)(
    'refuses to record a run over a file it could not read, rather than writing one without it',
    async () => {
      await inSandbox(async (sandbox) => {
        const file = join(sandbox, DOT_ENV);
        await writeFile(file, 'REBASED_DATABASE_URL=postgres://rebased@localhost/rebased\n');
        await chmod(file, 0o222);

        try {
          await expect(saveToDotEnv(RUN, SILENT)).rejects.toThrow();
        } finally {
          await chmod(file, 0o644);
        }
        expect(await readFile(file, 'utf8')).toContain('REBASED_DATABASE_URL=');
      });
    },
  );

  it('records a run once however many runs have been recorded in that file before', async () => {
    await inSandbox(async (sandbox) => {
      await saveToDotEnv(RUN, SILENT);
      await saveToDotEnv({ ...RUN, username: 'bob' }, SILENT);

      const written = await readFile(join(sandbox, DOT_ENV), 'utf8');
      expect(written.match(/^PUBLIC_GITLAB_USERNAME=/gm)).toHaveLength(1);
      expect((await readFromDotEnv()).username).toBe('bob');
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

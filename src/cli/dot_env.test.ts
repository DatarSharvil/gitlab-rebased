import { mkdtempSync, rmSync } from 'node:fs';
import { chmod, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOT_ENV, readFromDotEnv, saveToDotEnv } from './dot_env';
import type { Logger } from './run/logger';

const SILENT = { info: () => {}, success: () => {} } as unknown as Logger;

const RUN = { instanceUrl: 'https://gitlab.example.com', year: 2026 };

const PERMISSIONS_APPLY = process.getuid?.() !== 0;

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
        year: String(RUN.year),
        gatheredAt: expect.any(String),
      });
      expect(Date.parse(recorded.gatheredAt ?? '')).toBeGreaterThanOrEqual(Date.parse(before));
    });
  });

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
      expect((await readFromDotEnv()).year).toBe(String(RUN.year));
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
      await saveToDotEnv({ ...RUN, year: 2027 }, SILENT);

      const written = await readFile(join(sandbox, DOT_ENV), 'utf8');
      expect(written.match(/^PUBLIC_GITLAB_YEAR=/gm)).toHaveLength(1);
      expect((await readFromDotEnv()).year).toBe('2027');
    });
  });

  it('is nothing at all for a key the file does not carry', async () => {
    await inSandbox(async (sandbox) => {
      await writeFile(join(sandbox, DOT_ENV), 'PUBLIC_GITLAB_YEAR=2026\n');

      expect(await readFromDotEnv()).toEqual({
        instanceUrl: undefined,
        year: '2026',
        gatheredAt: undefined,
      });
    });
  });

  it('is read out of the file it is asked for, wherever that is', async () => {
    await inSandbox(async (sandbox) => {
      const elsewhere = join(sandbox, 'another.env');
      await writeFile(elsewhere, 'PUBLIC_GITLAB_YEAR=2027\n');

      expect((await readFromDotEnv(elsewhere)).year).toBe('2027');
    });
  });

  it('fails where there is no such file, rather than reading as a run that recorded nothing', async () => {
    await inSandbox(async (sandbox) => {
      await expect(readFromDotEnv(join(sandbox, 'absent.env'))).rejects.toThrow();
    });
  });
});

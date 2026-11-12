import { mkdtempSync, rmSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { markFixtures, whyNotOverwrite } from './overwrite';

const inCheckout = async (assert: (root: string) => Promise<void>): Promise<void> => {
  const root = mkdtempSync(join(tmpdir(), 'rebased-overwrite-'));
  try {
    await assert(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

const aReport = async (root: string, contents: string): Promise<void> => {
  await mkdir(join(root, 'tmp/published'), { recursive: true });
  await writeFile(join(root, 'tmp/published/user_info.json'), JSON.stringify({ contents }));
};

describe('whether fixtures:generate may overwrite what a checkout holds', () => {
  it('may, in a clean checkout with no report and no .env', async () => {
    await inCheckout(async (root) => {
      expect(await whyNotOverwrite(root)).toBeUndefined();
    });
  });

  it('may not, over a report something else wrote, and says where it is and how to overwrite it anyway', async () => {
    await inCheckout(async (root) => {
      await aReport(root, 'from a real run');

      const refusal = await whyNotOverwrite(root);
      expect(refusal).toContain('tmp/published');
      expect(refusal).toContain('--force');
    });
  });

  it('may, over the report and .env it wrote and marked itself', async () => {
    await inCheckout(async (root) => {
      await aReport(root, 'fixtures');
      await writeFile(join(root, '.env'), 'PUBLIC_GITLAB_YEAR=2026\n');
      await markFixtures(root);

      expect(await whyNotOverwrite(root)).toBeUndefined();
    });
  });

  it('may not, once a run has rewritten the report it marked', async () => {
    await inCheckout(async (root) => {
      await aReport(root, 'fixtures');
      await markFixtures(root);
      await aReport(root, 'from a real run');

      expect(await whyNotOverwrite(root)).toContain('tmp/published');
    });
  });

  it('may not, once a run has added a file beside the report it marked', async () => {
    await inCheckout(async (root) => {
      await aReport(root, 'fixtures');
      await markFixtures(root);
      await writeFile(join(root, 'tmp/published/contributions.json'), '[]');

      expect(await whyNotOverwrite(root)).toContain('tmp/published');
    });
  });

  it('may not, once a run has rewritten what .env records about the report it marked', async () => {
    await inCheckout(async (root) => {
      await aReport(root, 'fixtures');
      await writeFile(join(root, '.env'), 'PUBLIC_GITLAB_YEAR=2026\n');
      await markFixtures(root);
      await writeFile(join(root, '.env'), 'PUBLIC_GITLAB_YEAR=2025\n');

      expect(await whyNotOverwrite(root)).toContain('.env');
    });
  });

  it('may, over a .env holding only keys fixtures:generate leaves alone', async () => {
    await inCheckout(async (root) => {
      await writeFile(join(root, '.env'), 'REBASED_DATABASE_URL=postgres://rebased@localhost/rebased\n');

      expect(await whyNotOverwrite(root)).toBeUndefined();
    });
  });
});

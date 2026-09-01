import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

async function declaredVersion(): Promise<string> {
  const manifest = JSON.parse(await readFile(join(repoRoot, 'package.json'), 'utf8'));
  const pinned = /^pnpm@(.+)$/.exec(manifest.packageManager ?? '');

  if (!pinned) throw new Error('package.json has no `packageManager: "pnpm@<version>"`');
  return pinned[1];
}

async function corepackVersions(): Promise<string[]> {
  const ci = await readFile(join(repoRoot, '.gitlab-ci.yml'), 'utf8');
  return [...ci.matchAll(/corepack\s+prepare\s+pnpm@(\S+)\s+--activate/g)].map((m) => m[1]);
}

describe('the pnpm version', () => {
  it('is the same in package.json and every corepack line', async () => {
    const pinned = await declaredVersion();

    expect(await corepackVersions()).toEqual([pinned]);
  });
});

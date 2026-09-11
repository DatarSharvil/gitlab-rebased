import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

async function declaredVersion(): Promise<string> {
  const manifest = JSON.parse(await readFile(join(repoRoot, 'package.json'), 'utf8'));
  const pinned = manifest.devDependencies?.['@playwright/test'];

  if (!pinned) throw new Error('package.json has no `@playwright/test` devDependency');
  return pinned;
}

async function imageVersions(): Promise<string[]> {
  const ci = await readFile(join(repoRoot, '.gitlab-ci.yml'), 'utf8');
  return [...ci.matchAll(/mcr\.microsoft\.com\/playwright:v(\S+?)-noble/g)].map((match) => match[1]);
}

describe('the playwright version', () => {
  // The image ships the browsers, and playwright refuses to drive a build it was not
  // released against, so a bump to one that misses the other fails the smoke job.
  it('is the same in package.json and every CI image tag', async () => {
    const pinned = await declaredVersion();

    expect(await imageVersions()).toEqual([pinned]);
  });
});

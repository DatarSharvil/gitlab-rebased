import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

async function declaredVersion(): Promise<string> {
  const manifest = JSON.parse(await readFile(join(repoRoot, 'package.json'), 'utf8'));
  const declared: string | undefined = manifest.devDependencies?.['@biomejs/biome'];

  if (!declared) throw new Error('package.json has no `@biomejs/biome` devDependency');

  const version = /^\D*(\d+\.\d+\.\d+)$/.exec(declared)?.[1];

  if (!version) throw new Error(`cannot read a single version out of \`${declared}\``);
  return version;
}

async function schemaVersion(): Promise<string> {
  const url: string | undefined = JSON.parse(await readFile(join(repoRoot, 'biome.json'), 'utf8')).$schema;

  if (!url) throw new Error('biome.json has no `$schema`');

  const version = /^https:\/\/biomejs\.dev\/schemas\/(\d+\.\d+\.\d+)\/schema\.json$/.exec(url)?.[1];

  if (!version) throw new Error(`biome.json \`$schema\` is not a versioned biomejs.dev URL: ${url}`);
  return version;
}

describe('the biome version', () => {
  // Biome never checks its own config against the remote $schema, so a stale URL costs
  // nothing at lint time and quietly validates the file against the wrong set of keys.
  it('is the same in package.json and the biome.json $schema', async () => {
    expect(await schemaVersion()).toBe(await declaredVersion());
  });
});

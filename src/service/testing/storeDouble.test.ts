import { describe, expect, it } from 'vitest';
import { storeUrl } from './storeDouble';

describe('the store the tests take a schema of', () => {
  it('is the one the environment names', () => {
    const named = 'postgres://rebased:rebased@localhost:5432/rebased';

    expect(storeUrl({ REBASED_DATABASE_URL: named })).toBe(named);
  });

  it('fails naming the .env a new worktree lacks and how to start the store, where none is named', () => {
    expect(() => storeUrl({})).toThrow('.env');
    expect(() => storeUrl({})).toThrow('docker compose up -d postgres');
  });
});

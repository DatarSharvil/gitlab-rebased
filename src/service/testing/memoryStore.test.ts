import { describe, expect, it } from 'vitest';
import { aStore } from './memoryStore';
import { theStoreContract } from './storeContract';

describe('a store in memory', () => {
  theStoreContract(async (...reports) => aStore(...reports));

  it('holds no reference to what it was handed, a column holding text and not an object', async () => {
    const report = { user_info: { username: 'alice' }, issues: [] as unknown[] };
    const held = aStore({
      subjectId: 'gid://gitlab/User/1',
      username: 'alice',
      year: '2026',
      provenance: { instanceUrl: 'https://gitlab.example.com', gatheredAt: '2027-01-02T03:04:05.000Z', tokenOwner: 'subject' }, // biome-ignore format: one field a line
      report,
    });

    report.issues.push('added after it was stored');

    expect((await held.find('alice', '2026'))?.report).toEqual({ user_info: { username: 'alice' }, issues: [] });
  });
});

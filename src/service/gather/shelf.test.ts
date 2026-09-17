import { describe, expect, it } from 'vitest';
import { inMemory } from '../testing/shelfDouble';
import { type Kept, type Run, shelf, shelvedAt } from './shelf';

const A_RUN: Run = {
  account: 42,
  username: 'rebased-reviewer',
  year: 2026,
  instanceUrl: 'https://gitlab.example.com',
  startedAt: Date.parse('2027-01-02T03:04:05.000Z'),
  arrivals: [{ name: 'user_info', records: { username: 'rebased-reviewer' }, afterMs: 412 }],
};

describe('a gather a browser put down', () => {
  it('is found again by whose it is and which year, a reload being what it is there for', async () => {
    const held = shelf(inMemory());

    await held.put(A_RUN);

    expect(await held.taken(A_RUN.account, A_RUN.year)).toEqual(A_RUN);
  });

  // The account and not the username, so a run is still theirs after a rename — and never somebody
  // else's after that name is registered again.
  it.each([
    ['another year of the same account', { account: A_RUN.account, year: 2025 }],
    ['the same year of another account', { account: 43, year: A_RUN.year }],
  ])('is not the one taken for %s', async (_case, { account, year }) => {
    const held = shelf(inMemory());

    await held.put(A_RUN);

    expect(await held.taken(account, year)).toBeUndefined();
  });

  it('is nothing at all where no gather has been run in this browser', async () => {
    expect(await shelf(inMemory()).taken(A_RUN.account, A_RUN.year)).toBeUndefined();
  });

  // Written once per record set and the whole run each time, the frame being what says how far it
  // got — so what a reload finds is everything that had arrived by the last write.
  it('is what had arrived when it was last written, records and all', async () => {
    const held = shelf(inMemory());
    const arrivals = [...A_RUN.arrivals, { name: 'issues', records: { publicIssues: [{ iid: '1' }] }, afterMs: 900 }];

    await held.put(A_RUN);
    await held.put({ ...A_RUN, arrivals, endedMs: 1200 });

    expect(await held.taken(A_RUN.account, A_RUN.year)).toEqual({ ...A_RUN, arrivals, endedMs: 1200 });
  });

  it('carries why it stopped, where it stopped short of finishing', async () => {
    const held = shelf(inMemory());

    await held.put({ ...A_RUN, endedMs: 1200, failure: 'The authorisation ran out' });

    expect((await held.taken(A_RUN.account, A_RUN.year))?.failure).toBe('The authorisation ran out');
  });

  // A page that shipped before this one wrote a different shape, and the store outlives the page.
  it.each([
    ['nothing a page wrote', 'a gather, honestly'],
    ['one the arrivals went missing from', { ...A_RUN, arrivals: undefined }],
    ['one with no account on it to be anybody’s', { ...A_RUN, account: undefined }],
    ['one whose arrivals are not arrivals', { ...A_RUN, arrivals: [{ afterMs: 412 }] }],
  ])('is not read back off %s', async (_case, written) => {
    const kept: Kept = inMemory();
    await kept.put(shelvedAt(A_RUN.account, A_RUN.year), written);

    expect(await shelf(kept).taken(A_RUN.account, A_RUN.year)).toBeUndefined();
  });
});

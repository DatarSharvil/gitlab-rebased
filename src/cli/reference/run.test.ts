import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { A_LIST } from '~/shared/bounds';
import { UNATTRIBUTED } from '../census';
import {
  capturedRequests,
  type ReferenceRun,
  type RequestCounts,
  referenceRun,
  requestChanges,
  requestsOf,
} from './run';

const longestListIn = (value: unknown): number => {
  if (Array.isArray(value)) return Math.max(value.length, ...value.map(longestListIn));
  if (value !== null && typeof value === 'object') return Math.max(0, ...Object.values(value).map(longestListIn));
  return 0;
};

describe('the reference run', () => {
  let first: ReferenceRun;
  let second: ReferenceRun;
  let recorded: RequestCounts;

  beforeAll(async () => {
    // No logger to pass reaches the one each processor builds for itself.
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    first = await referenceRun();
    second = await referenceRun();
    recorded = await capturedRequests();
  }, 60_000);

  afterAll(() => {
    vi.restoreAllMocks();
  });

  // Byte for byte on purpose: a comparison that ignored a field could not see a change to it.
  it('publishes the same bytes when the same input is gathered again', () => {
    expect([...second.published]).toEqual([...first.published]);
  });

  it('charges every request it makes to a processor, leaving none unaccounted for', () => {
    expect(first.requests.map(({ processor }) => processor)).not.toContain(UNATTRIBUTED);
    expect(first.totalRequests).toBeGreaterThan(0);
  });

  it('sets the bound every published list is held to, at ten times the longest it publishes', () => {
    const longest = Math.max(...[...first.published.values()].map((file) => longestListIn(JSON.parse(file))));

    expect(
      A_LIST,
      `The longest list the reference run publishes is ${longest} long. Set A_LIST in src/shared/bounds.ts to ten times that.`,
    ).toBe(longest * 10);
  });

  // Requests only, never wall time: the same gather on a slower machine makes exactly these requests.
  it('costs exactly what the committed census records', () => {
    expect(
      requestChanges(recorded, requestsOf(first)),
      'The reference run no longer costs what src/cli/reference/census.json records. If that is intended — an optimisation that saves requests, or a feature worth what it spends — run `pnpm reference:capture`, and let the new figures be reviewed as part of this change.',
    ).toEqual([]);
  });
});

describe('the recorded census', () => {
  // Raising the record is a deliberate act, and a deliberate act is a hand edit: both shapes arrive that way.
  it.each([
    ['is not the shape a capture writes', JSON.stringify({ total: 42 })],
    ['is not JSON at all', '{ "total": 42,'],
  ])('refuses a census that %s', async (_, contents) => {
    const elsewhere = await mkdtemp(join(tmpdir(), 'rebased-malformed-census-'));

    try {
      await writeFile(join(elsewhere, 'census.json'), contents);

      await expect(capturedRequests(join(elsewhere, 'census.json'))).rejects.toThrow(/census\.json is not a reference/);
    } finally {
      await rm(elsewhere, { recursive: true, force: true });
    }
  });
});

import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  capturedRequests,
  type ReferenceRun,
  type RequestCounts,
  referenceRun,
  requestChanges,
  requestsOf,
} from './run';

describe('the reference run', () => {
  let first: ReferenceRun;
  let second: ReferenceRun;
  let recorded: RequestCounts;

  beforeAll(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    first = await referenceRun();
    second = await referenceRun();
    recorded = await capturedRequests();
  }, 60_000);

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('publishes the same bytes when the same input is gathered again', () => {
    expect([...second.published]).toEqual([...first.published]);
  });

  it('costs exactly what the committed census records', () => {
    expect(
      requestChanges(recorded, requestsOf(first)),
      'The reference run no longer costs what src/cli/reference/census.json records. If that is intended — an optimisation that saves requests, or a feature worth what it spends — run `pnpm reference:capture`, and let the new figures be reviewed as part of this change.',
    ).toEqual([]);
  });
});

describe('the recorded census', () => {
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

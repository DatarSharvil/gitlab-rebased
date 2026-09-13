import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { UNATTRIBUTED } from '../census';
import { GitLabApiClient } from '../client';
import { PUBLISHED_FILES, type PublishedFile } from '../published_data';
import { capturedPublished, describeRun, EXPECTED_DIR, type ReferenceRun, referenceRun } from './run';

/**
 * The gather, end to end, against the synthetic GitLab. It is the point every later change to the
 * gather is measured from: what it publishes is committed beside it, so a change that alters the
 * output says so as a diff rather than as a number somebody has to notice, and what it costs is
 * counted, so a change that makes the run more expensive is a fact rather than an impression.
 *
 * Run twice, because two of the questions here are about a second run: whether the same input
 * publishes the same bytes, and whether it costs the same.
 */
describe('the reference run', () => {
  let first: ReferenceRun;
  let second: ReferenceRun;
  let captured: Map<PublishedFile, string>;

  beforeAll(async () => {
    // The pipeline narrates itself to the console, and there is no logger to pass that reaches the
    // one each processor builds for itself.
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    first = await referenceRun();
    second = await referenceRun();
    captured = await capturedPublished();
  }, 60_000);

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('gathers with no token and no network, and writes the whole set of published files', () => {
    expect([...first.published.keys()].sort()).toEqual([...PUBLISHED_FILES].sort());
  });

  /**
   * Byte for byte, on purpose. A comparison that ignored a field would be one that cannot see a
   * change to it, and every loosening has to be argued for by a diff that proves it necessary.
   * Nothing has yet.
   */
  it.each(PUBLISHED_FILES)('publishes %s exactly as it is committed', (file) => {
    expect(
      first.published.get(file),
      `${file}.json differs from the committed reference output. If the change is intended, run \`pnpm reference:capture\` and review the diff as part of this change.`,
    ).toBe(captured.get(file));
  });

  // The state a tenth processor arrives in: a published file the capture has never seen. A missing
  // path is the diagnosis nobody can act on; the command that fixes it is the one that can.
  it('says what to run when a published file has no capture at all', async () => {
    await expect(capturedPublished(join(EXPECTED_DIR, 'nowhere'))).rejects.toThrow(/reference:capture/);
  });

  // And says it only then. A capture that is there and unreadable has some other fix, and a run
  // answering every refusal the filesystem makes with the same sentence sends somebody after the
  // wrong one. Every capture is present here, so nothing but the unreadable one can be the cause.
  it('passes on a refusal that is not a missing capture', async () => {
    const elsewhere = await mkdtemp(join(tmpdir(), 'rebased-unreadable-'));
    const [unreadable, ...readable] = PUBLISHED_FILES;

    try {
      await mkdir(join(elsewhere, `${unreadable}.json`));
      await Promise.all(readable.map((file) => writeFile(join(elsewhere, `${file}.json`), '')));

      await expect(capturedPublished(elsewhere)).rejects.toThrow(/EISDIR/);
    } finally {
      await rm(elsewhere, { recursive: true, force: true });
    }
  });

  // And the other direction, which the comparison above cannot see: a capture never deletes, so a
  // published file renamed out from under one leaves a file nothing compares against, and the
  // golden master goes on reading as met with an orphan sitting in it.
  it('holds a capture for every published file and nothing besides', async () => {
    expect((await readdir(EXPECTED_DIR)).sort()).toEqual(PUBLISHED_FILES.map((file) => `${file}.json`).sort());
  });

  it('publishes the same bytes when the same input is gathered again', () => {
    expect([...second.published]).toEqual([...first.published]);
  });

  it('charges every request it makes to a processor, leaving none unaccounted for', () => {
    expect(first.requests.map(({ processor }) => processor)).not.toContain(UNATTRIBUTED);
    expect(first.totalRequests).toBeGreaterThan(0);
  });

  /**
   * Every processor the pipeline runs, including the one whose output nothing saves. A count that
   * landed on one processor for the work of another would still add up, and would send the next
   * change to optimise the wrong one.
   */
  it('charges requests to each of the processors that make them', () => {
    expect(first.requests.map(({ processor }) => processor).sort()).toEqual([...PUBLISHED_FILES, 'groups'].sort());
  });

  it('makes the same requests, charged the same way, when the same input is gathered again', () => {
    expect(second.requests).toEqual(first.requests);
    expect(second.totalRequests).toBe(first.totalRequests);
  });

  /**
   * The question the count alone cannot answer: whether the run is long because of how many
   * requests it makes, or because of work it did a step at a time that could have overlapped.
   *
   * Only that it is reported, and within its bounds. The figure against the double is a fraction of
   * one, because an answer from memory costs microseconds and the span is nearly all idle — what
   * the arithmetic itself does with overlapping and with serial requests is pinned in
   * `client.test.ts`, where the two are held apart for a real interval.
   */
  it('reports how busy the concurrency limiter was', () => {
    expect(first.occupancy.elapsedMs).toBeGreaterThan(0);
    expect(first.occupancy.mean).toBeGreaterThan(0);
    expect(first.occupancy.mean).toBeLessThanOrEqual(GitLabApiClient.CONCURRENCY);
  });

  // A measurement nobody can read is one nobody acts on, so the capture leaves both readings behind
  // in the form somebody comparing two runs would want them: a headline, then a row per processor.
  it('says all of that in one report', () => {
    const [headline, ...perProcessor] = describeRun(first);

    expect(headline).toContain(`${first.totalRequests} API requests`);
    expect(headline).toContain(`mean of ${first.occupancy.mean.toFixed(2)} of ${GitLabApiClient.CONCURRENCY}`);
    expect(perProcessor).toEqual(
      first.requests.map(({ processor, requests }) =>
        expect.stringMatching(new RegExp(`^\\s+${requests}\\s+${processor}$`)),
      ),
    );
  });
});

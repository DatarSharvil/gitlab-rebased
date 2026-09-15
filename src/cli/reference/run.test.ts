import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { UNATTRIBUTED } from '../census';
import { GitLabApiClient } from '../client';
import { describeRun } from '../gather';
import { PUBLISHED_FILES, type PublishedFile } from '../published_data';
import { CALIBRATED_WORLD } from '../testing/world';
import {
  capture,
  capturedPublished,
  capturedRequests,
  EXPECTED_DIR,
  type ReferenceRun,
  type RequestCounts,
  referenceRun,
  requestChanges,
  requestsOf,
} from './run';

describe('the reference run', () => {
  let first: ReferenceRun;
  let second: ReferenceRun;
  let captured: Map<PublishedFile, string>;
  let recorded: RequestCounts;

  beforeAll(async () => {
    // No logger to pass reaches the one each processor builds for itself.
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    first = await referenceRun();
    // Run twice: two of the questions here are about a second run.
    second = await referenceRun();
    captured = await capturedPublished();
    recorded = await capturedRequests();
  }, 60_000);

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('gathers with no token and no network, and writes the whole set of published files', () => {
    expect([...first.published.keys()].sort()).toEqual([...PUBLISHED_FILES].sort());
  });

  // Byte for byte on purpose: a comparison that ignored a field could not see a change to it.
  it.each(PUBLISHED_FILES)('publishes %s exactly as it is committed', (file) => {
    expect(
      first.published.get(file),
      `${file}.json differs from the committed reference output. If the change is intended, run \`pnpm reference:capture\` and review the diff as part of this change.`,
    ).toBe(captured.get(file));
  });

  // The state a tenth processor arrives in: a missing path is the diagnosis nobody can act on, the command is not.
  it('says what to run when a published file has no capture at all', async () => {
    await expect(capturedPublished(join(EXPECTED_DIR, 'nowhere'))).rejects.toThrow(/reference:capture/);
  });

  // Every capture is present here, so nothing but the unreadable one can be the cause.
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

  // The byte comparison cannot say the panel has anything to draw: over an empty overlap it renders nothing.
  // Counted, not asserted non-empty: an overlap of one is the same artefact a step from zero.
  it('publishes a subject whose stars the collaborators share, so the panel has a grid to draw', () => {
    const { users } = JSON.parse(first.published.get('user_details') ?? '') as {
      users: { username: string; starredProjects: { fullPath: string }[] }[];
    };
    const subject = users.find(({ username }) => username === CALIBRATED_WORLD.username);
    const starred = new Set(subject?.starredProjects.map(({ fullPath }) => fullPath));
    const sharing = users.filter(
      ({ username, starredProjects }) =>
        username !== CALIBRATED_WORLD.username && starredProjects.some(({ fullPath }) => starred.has(fullPath)),
    );

    expect(starred.size).toBe(4);
    expect(sharing).toHaveLength(2);
  });

  // A capture that rewrote the output and left the cost behind would go green on one and stay red on the other.
  it('captures what the run published and what it cost together', async () => {
    const elsewhere = await mkdtemp(join(tmpdir(), 'rebased-capture-'));

    try {
      await capture(first, join(elsewhere, 'expected'), join(elsewhere, 'census.json'));

      expect(await capturedPublished(join(elsewhere, 'expected'))).toEqual(first.published);
      expect(await capturedRequests(join(elsewhere, 'census.json'))).toEqual(requestsOf(first));
    } finally {
      await rm(elsewhere, { recursive: true, force: true });
    }
  });

  it('charges every request it makes to a processor, leaving none unaccounted for', () => {
    expect(first.requests.map(({ processor }) => processor)).not.toContain(UNATTRIBUTED);
    expect(first.totalRequests).toBeGreaterThan(0);
  });

  // A count landing on the wrong processor still adds up, and sends the next change to optimise the wrong one.
  it('charges requests to each of the processors that make them', () => {
    expect(first.requests.map(({ processor }) => processor).sort()).toEqual([...PUBLISHED_FILES, 'groups'].sort());
  });

  it('makes the same requests, charged the same way, when the same input is gathered again', () => {
    expect(second.requests).toEqual(first.requests);
    expect(second.totalRequests).toBe(first.totalRequests);
  });

  // Requests only, never wall time: the same gather on a slower machine makes exactly these requests.
  it('costs exactly what the committed census records', () => {
    expect(
      requestChanges(recorded, requestsOf(first)),
      'The reference run no longer costs what src/cli/reference/census.json records. If that is intended — an optimisation that saves requests, or a feature worth what it spends — run `pnpm reference:capture`, and let the new figures be reviewed as part of this change.',
    ).toEqual([]);
  });

  // A fraction of one against the double: an answer from memory costs microseconds, and the span is nearly all idle.
  // Only that it is reported and within bounds: the arithmetic is pinned in `client.test.ts`, over a real interval.
  it('reports how busy the concurrency limiter was', () => {
    expect(first.occupancy.elapsedMs).toBeGreaterThan(0);
    expect(first.occupancy.mean).toBeGreaterThan(0);
    expect(first.occupancy.mean).toBeLessThanOrEqual(GitLabApiClient.CONCURRENCY);
  });

  // A measurement nobody can read is one nobody acts on: a headline, then a row per processor.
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

describe('the recorded census', () => {
  const census = (total: number, byProcessor: Record<string, number>): RequestCounts => ({ total, byProcessor });

  // The same two refusals, for the same reason as the published capture above.
  it('says what to run when the census has never been captured', async () => {
    await expect(capturedRequests(join(EXPECTED_DIR, 'nowhere.json'))).rejects.toThrow(/reference:capture/);
  });

  it('passes on a refusal that is not a missing census', async () => {
    const elsewhere = await mkdtemp(join(tmpdir(), 'rebased-unreadable-census-'));

    try {
      await mkdir(join(elsewhere, 'census.json'));

      await expect(capturedRequests(join(elsewhere, 'census.json'))).rejects.toThrow(/EISDIR/);
    } finally {
      await rm(elsewhere, { recursive: true, force: true });
    }
  });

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

  it('reports nothing when a run costs exactly what is recorded', () => {
    expect(requestChanges(census(3, { epics: 1, issues: 2 }), census(3, { epics: 1, issues: 2 }))).toEqual([]);
  });

  it('names a processor that got more expensive, with both counts and the difference', () => {
    expect(requestChanges(census(3, { epics: 1, issues: 2 }), census(5, { epics: 1, issues: 4 }))).toContain(
      'The issues processor makes 4 API requests, 2 more than the 2 recorded.',
    );
  });

  it('names a processor that got cheaper the same way', () => {
    expect(requestChanges(census(3, { epics: 1, issues: 2 }), census(2, { epics: 1, issues: 1 }))).toContain(
      'The issues processor makes 1 API request, 1 fewer than the 2 recorded.',
    );
  });

  // The two a per-processor comparison would miss if it walked one side only.
  it('counts a processor the record has never seen up from nothing', () => {
    expect(requestChanges(census(1, { issues: 1 }), census(4, { epics: 3, issues: 1 }))).toContain(
      'The epics processor makes 3 API requests, 3 more than the 0 recorded.',
    );
  });

  it('counts a processor that stopped making requests down to nothing', () => {
    expect(requestChanges(census(4, { epics: 3, issues: 1 }), census(1, { issues: 1 }))).toContain(
      'The epics processor makes 0 API requests, 3 fewer than the 3 recorded.',
    );
  });

  // A change that moves three requests between processors costs the same; one that adds three is a regression.
  it('reports the total as well as the processors that make it up', () => {
    expect(requestChanges(census(3, { epics: 1, issues: 2 }), census(5, { epics: 1, issues: 4 }))).toContain(
      'The reference run makes 5 API requests, 2 more than the 3 recorded.',
    );
  });
});

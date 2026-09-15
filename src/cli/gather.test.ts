import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { GitLabApiClient, type GitLabTransport } from './client';
import { describeRun, gather, type RunCost } from './gather';
import { Logger } from './logger';
import { PUBLISHED_FILES } from './published_data';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from './testing/gitlab_double';
import { WORLD } from './testing/world';

const configFor = (outputPath: string) => ({
  instanceUrl: WORLD.instanceUrl,
  username: WORLD.username,
  year: WORLD.year,
  outputPath,
});

describe('a gather', () => {
  let outputPath: string;

  beforeAll(() => {
    // The pipeline narrates itself to the console, and each processor builds its own logger.
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  afterEach(async () => {
    await rm(outputPath, { recursive: true, force: true });
  });

  /**
   * The transport is the only thing that says where an answer came from, so a request that reached
   * past it would be one the double never answered and the census never counted. Counting what the
   * handed transport was asked for against what the run reports is how that is checked without a
   * network to watch.
   */
  it('drives the whole pipeline through the transport it is handed, and through nothing else', async () => {
    outputPath = await mkdtemp(join(tmpdir(), 'rebased-gather-'));
    const double = gitlabDouble(NOTHING_FOREIGN_IS_READABLE);
    let asked = 0;
    const watched: GitLabTransport = {
      gql: (query, variables, signal) => {
        asked++;
        return double.gql(query, variables, signal);
      },
      rest: (url, signal) => {
        asked++;
        return double.rest(url, signal);
      },
    };

    const cost = await gather(watched, configFor(outputPath), new Logger());

    expect(asked).toBe(cost.totalRequests);
    expect((await readdir(outputPath)).sort()).toEqual(PUBLISHED_FILES.map((file) => `${file}.json`).sort());
  });

  it('reports what the run cost, charged to the processors that spent it', async () => {
    outputPath = await mkdtemp(join(tmpdir(), 'rebased-gather-'));

    const cost = await gather(gitlabDouble(NOTHING_FOREIGN_IS_READABLE), configFor(outputPath), new Logger());

    expect(cost.requests.reduce((sum, { requests }) => sum + requests, 0)).toBe(cost.totalRequests);
    expect(cost.totalRequests).toBeGreaterThan(0);
    expect(cost.occupancy.mean).toBeGreaterThan(0);
    expect(cost.occupancy.mean).toBeLessThanOrEqual(GitLabApiClient.CONCURRENCY);
  });
});

describe('the report on what a run cost', () => {
  const cost: RunCost = {
    requests: [
      { processor: 'issues', requests: 100 },
      { processor: 'epics', requests: 7 },
    ],
    totalRequests: 107,
    occupancy: { mean: 4.25, elapsedMs: 1234.6 },
  };

  // Exactly, because the column is the report: it is as wide as the total, so the counts line up
  // under one another however far apart the heaviest processor and the lightest are.
  it('leads with the totals, then one aligned row per processor', () => {
    expect(describeRun(cost)).toEqual([
      `107 API requests over 1235ms, at a mean of 4.25 of ${GitLabApiClient.CONCURRENCY} concurrent`,
      '  100  issues',
      '    7  epics',
    ]);
  });
});

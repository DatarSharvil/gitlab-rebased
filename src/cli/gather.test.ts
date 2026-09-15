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

  // A request reaching past the transport is one the double never answered and the census never counted.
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

  // Exact, because the column is the report: as wide as the total, so the counts line up under one another.
  it('leads with the totals, then one aligned row per processor', () => {
    expect(describeRun(cost)).toEqual([
      `107 API requests over 1235ms, at a mean of 4.25 of ${GitLabApiClient.CONCURRENCY} concurrent`,
      '  100  issues',
      '    7  epics',
    ]);
  });
});

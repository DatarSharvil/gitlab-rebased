import { type ProcessorRequests, RequestCensus } from './census';
import { GitLabApiClient, type GitLabTransport, type Occupancy } from './client';
import type { ETLConfig } from './config';
import { GitLabETL } from './etl';
import type { Logger } from './logger';

/** What a run asked the API for, and how much of the asking overlapped. */
export interface RunCost {
  /** What each processor asked for, the heaviest first. */
  readonly requests: readonly ProcessorRequests[];
  readonly totalRequests: number;
  readonly occupancy: Occupancy;
}

/**
 * The whole pipeline, driven through the transport it is handed and counting what it asks for on
 * the way past. The transport is the only thing that decides where the answers come from — the
 * network, the test double, or a tape — so a run against any of them is the same gather, measured
 * the same way, and the three are comparable because of it.
 *
 * No token, and none to pass: a token is what a transport is built with, and this one arrives
 * already built. The empty one below reaches the client, which uses it only to build the transport
 * it was given instead.
 */
export const gather = async (
  transport: GitLabTransport,
  config: Omit<ETLConfig, 'token'>,
  logger: Logger,
): Promise<RunCost> => {
  const census = new RequestCensus();
  const client = new GitLabApiClient('', config.instanceUrl, logger, census.counting(transport));

  await new GitLabETL(client, logger, { ...config, token: '' }).run();

  return { requests: census.byProcessor(), totalRequests: census.total, occupancy: client.occupancy };
};

/**
 * What the run cost, in the form somebody comparing two runs would want it. The mean occupancy is
 * what tells a run held up by the number of requests it makes from one held up by work it did a
 * step at a time: near the limit is the first, near one is the second.
 *
 * The span is from the first slot taken to the last one given back, idle stretches included, so the
 * mean is the run's parallelism rather than its parallelism while busy. Near zero is a third
 * reading, and the one a gather answered from memory gives: it spends nearly all of that span
 * waiting on nothing. Latencies are what make it a reading about a real gather.
 */
export const describeRun = (run: RunCost): string[] => {
  const column = String(run.totalRequests).length;

  return [
    `${run.totalRequests} API requests over ${Math.round(run.occupancy.elapsedMs)}ms, at a mean of ${run.occupancy.mean.toFixed(2)} of ${GitLabApiClient.CONCURRENCY} concurrent`,
    ...run.requests.map(({ processor, requests }) => `  ${String(requests).padStart(column)}  ${processor}`),
  ];
};

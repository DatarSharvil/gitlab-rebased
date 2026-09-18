import { type CallScope, type ProcessorRequests, RequestCensus } from './census';
import { GitLabApiClient, type GitLabTransport, type Occupancy } from './client';
import type { ETLConfig } from './config';
import { GitLabETL } from './run/etl';
import type { Logger } from './run/logger';
import type { Sink } from './run/sink';

/** The whole of what the core does not decide, so it reaches for none of it and runs anywhere. */
export interface GatherRequest {
  readonly transport: GitLabTransport;
  readonly config: Omit<ETLConfig, 'token'>;
  readonly sink: Sink;
  readonly logger: Logger;
  readonly scope: CallScope;
}

export interface RunCost {
  /** What each processor asked for, the heaviest first. */
  readonly requests: readonly ProcessorRequests[];
  readonly totalRequests: number;
  readonly occupancy: Occupancy;
}

export const gather = async ({ transport, config, sink, logger, scope }: GatherRequest): Promise<RunCost> => {
  const census = new RequestCensus(scope);
  // A token is what a transport is built with, and this one arrives built, so the empty one is never used.
  const client = new GitLabApiClient('', config.instanceUrl, logger, census.counting(transport));

  await new GitLabETL(client, logger, { ...config, token: '' }, sink, scope).run();

  return { requests: census.byProcessor(), totalRequests: census.total, occupancy: client.occupancy };
};

/** Reading the mean: near `CONCURRENCY` is request-bound, near one is step-by-step, near zero is from memory. */
export const describeRun = (run: RunCost): string[] => {
  const column = String(run.totalRequests).length;

  return [
    `${run.totalRequests} API requests over ${Math.round(run.occupancy.elapsedMs)}ms, at a mean of ${run.occupancy.mean.toFixed(2)} of ${GitLabApiClient.CONCURRENCY} concurrent`,
    ...run.requests.map(({ processor, requests }) => `  ${String(requests).padStart(column)}  ${processor}`),
  ];
};

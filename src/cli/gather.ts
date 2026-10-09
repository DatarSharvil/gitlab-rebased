import { type CallScope, type ProcessorRequests, RequestCensus } from './census';
import { GitLabApiClient, type GitLabTransport, type Occupancy } from './client';
import type { ETLConfig } from './config';
import type { PublishedFile } from './published_files';
import { aPauseSaying, type Pause } from './rate_limit';
import { GitLabETL } from './run/etl';
import type { Resuming } from './run/gathered';
import type { Logger } from './run/logger';
import type { Sink } from './run/sink';

export interface GatherRequest {
  readonly transport: GitLabTransport;
  readonly config: Omit<ETLConfig, 'token'>;
  readonly sink: Sink;
  readonly logger: Logger;
  readonly scope: CallScope;
  readonly resuming?: Resuming;
  readonly gathering?: readonly PublishedFile[];
  readonly pause?: Pause;
  readonly census?: RequestCensus;
}

export interface RunCost {
  readonly requests: readonly ProcessorRequests[];
  readonly totalRequests: number;
  readonly occupancy: Occupancy;
}

export const gather = async (request: GatherRequest): Promise<RunCost> => {
  const { transport, config, sink, logger, scope, resuming, gathering } = request;
  const { pause = aPauseSaying(logger), census = new RequestCensus(scope) } = request;
  const client = new GitLabApiClient('', config.instanceUrl, logger, census.counting(pause.through(transport)));

  await new GitLabETL(client, logger, { ...config, token: '' }, sink, scope, resuming, gathering).run();

  return { requests: census.byProcessor(), totalRequests: census.total, occupancy: client.occupancy };
};

export const describeRun = (run: RunCost): string[] => {
  const column = String(run.totalRequests).length;

  return [
    `${run.totalRequests} API requests over ${Math.round(run.occupancy.elapsedMs)}ms, at a mean of ${run.occupancy.mean.toFixed(2)} of ${GitLabApiClient.CONCURRENCY} concurrent`,
    ...run.requests.map(({ processor, requests }) => `  ${String(requests).padStart(column)}  ${processor}`),
  ];
};

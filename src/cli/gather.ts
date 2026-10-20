import { type CallScope, type ProcessorRequests, RequestCensus } from './census';
import { GitLabApiClient, type GitLabTransport, type Occupancy } from './client';
import type { ETLConfig } from './config';
import { Verdicts } from './publishability/verdicts';
import { aPauseSaying, type Pause } from './rate_limit';
import { GitLabETL } from './run/etl';
import type { Resuming } from './run/gathered';
import type { Logger } from './run/logger';
import type { Sink } from './run/sink';

export interface GatherRequest {
  readonly transport: GitLabTransport;
  readonly config: ETLConfig;
  readonly sink: Sink;
  readonly logger: Logger;
  readonly scope: CallScope;
  readonly resuming?: Resuming;
  readonly pause?: Pause;
  readonly paced?: (ms: number) => void;
  readonly census?: RequestCensus;
}

export interface RunCost {
  readonly requests: readonly ProcessorRequests[];
  readonly totalRequests: number;
  readonly repeated: number;
  readonly occupancy: Occupancy;
}

export const gather = async (request: GatherRequest): Promise<RunCost> => {
  const { transport, config, sink, logger, scope, resuming, paced } = request;
  const { pause = aPauseSaying(logger), census = new RequestCensus(scope) } = request;
  const client = new GitLabApiClient(
    logger,
    census.counting(transport, (sent) => pause.through(sent, { paced })),
  );

  const verdicts = new Verdicts(client, logger, config);

  await new GitLabETL(client, logger, config, sink, scope, verdicts, resuming).run();

  return {
    requests: census.byProcessor(),
    totalRequests: census.total,
    repeated: census.repeated,
    occupancy: client.occupancy,
  };
};

export const describeRun = (run: RunCost): string[] => {
  const row = (requests: number, named: string) =>
    `  ${String(requests).padStart(String(run.totalRequests).length)}  ${named}`;

  return [
    `${run.totalRequests} API requests and ${run.repeated} repeated after a 429, over ${Math.round(run.occupancy.elapsedMs)}ms, at a mean of ${run.occupancy.mean.toFixed(2)} of ${GitLabApiClient.CONCURRENCY} concurrent`,
    ...run.requests.flatMap(({ processor, requests, operations }) => [
      row(requests, processor),
      ...Object.entries(operations).map(([operation, asked]) => row(asked, `  ${operation}`)),
    ]),
  ];
};

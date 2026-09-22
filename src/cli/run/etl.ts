import { CapabilityETLProcessor } from '../capabilities/capabilities_etl';
import type { CallScope } from '../census';
import type { GitLabApiClient } from '../client';
import type { ETLConfig } from '../config';
import { EpicETLProcessor } from '../epics/epics_etl';
import { GroupETLProcessor } from '../groups/group_etl';
import { GroupInfoClient } from '../groups/group_info_client';
import { IssueETLProcessor } from '../issues/issue_etl';
import { MergeRequestETLProcessor } from '../merge_request/merge_request_etl';
import { MERGE_REQUEST_VARIANTS } from '../merge_request/merge_request_variants';
import { NetworkGraphETLProcessor } from '../network_graph/network_graph_etl';
import { ProjectInfoClient } from '../projects/project_info_client';
import { UserDetailsETLProcessor } from '../user_info/user_details_etl';
import { UserETLProcessor } from '../user_info/user_etl';
import type { ETLProcessorOptions, Runnable } from './etl_processor';
import { Gathered } from './gathered';
import type { Logger } from './logger';
import { inRunOrder } from './run_order';
import type { Sink } from './sink';

export class GitLabETL {
  private readonly client: GitLabApiClient;
  private readonly logger: Logger;
  private readonly config: ETLConfig;
  private readonly sink: Sink;
  private readonly scope: CallScope;

  constructor(client: GitLabApiClient, logger: Logger, config: ETLConfig, sink: Sink, scope: CallScope) {
    this.client = client;
    this.logger = logger;
    this.config = config;
    this.sink = sink;
    this.scope = scope;
  }

  async run(): Promise<void> {
    this.logger.info('Starting GitLab ETL pipeline');

    const projectInfoClient = new ProjectInfoClient(
      this.client,
      this.logger.prefixed('[Project Info Client]'),
      this.config,
    );
    const groupInfoClient = new GroupInfoClient(this.client, this.logger.prefixed('[Group Info Client]'), this.config);

    const dependencies = {
      client: this.client,
      config: this.config,
      sink: this.sink,
      scope: this.scope,
      // Every processor's output whatever the sink does with it, which is where a later one reads a sibling's.
      gathered: new Gathered(),
      projectInfoClient,
      groupInfoClient,
    };

    // One at a time: a processor's losses are drained off the shared client and reported as its own (#216).
    for (const processor of inRunOrder(processorsFor(dependencies, this.logger))) {
      await processor.process();
    }

    this.logger.success('ETL pipeline completed successfully');
  }
}

/** Exported so a test can read what each one declares without driving a run. */
export const processorsFor = (dependencies: Omit<ETLProcessorOptions, 'logger'>, logger: Logger): Runnable[] => {
  const capabilityProcessor = new CapabilityETLProcessor({
    ...dependencies,
    logger: logger.prefixed('[Capabilities]'),
  });

  return [
    capabilityProcessor,
    new UserETLProcessor({ ...dependencies, logger: logger.prefixed('[User Info]') }),
    new GroupETLProcessor({ ...dependencies, logger: logger.prefixed('[Groups]') }),
    new EpicETLProcessor({ ...dependencies, logger: logger.prefixed('[Epics]') }),
    new IssueETLProcessor({ ...dependencies, logger: logger.prefixed('[Issues]') }),
    ...MERGE_REQUEST_VARIANTS.map(
      (variant) =>
        new MergeRequestETLProcessor({
          ...dependencies,
          logger: logger.prefixed(`[${variant.mrType} MRs]`),
          variant,
        }),
    ),
    new NetworkGraphETLProcessor({
      ...dependencies,
      logger: logger.prefixed('[Network Graph]'),
      batchedIssueLinks: () => capabilityProcessor.batchedIssueLinks,
    }),
    new UserDetailsETLProcessor({ ...dependencies, logger: logger.prefixed('[User Details]') }),
  ];
};

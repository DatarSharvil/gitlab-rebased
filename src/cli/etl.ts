import { CapabilityETLProcessor } from './capabilities/capabilities_etl';
import type { GitLabApiClient } from './client';
import type { ETLConfig } from './config';
import { EpicETLProcessor } from './epics/epics_etl';
import { Gathered } from './gathered';
import { GroupETLProcessor } from './groups/group_etl';
import { GroupInfoClient } from './groups/group_info_client';
import { IssueETLProcessor } from './issues/issue_etl';
import { Logger } from './logger';
import { MergeRequestETLProcessor } from './merge_request/merge_request_etl';
import { MERGE_REQUEST_VARIANTS } from './merge_request/merge_request_variants';
import { NetworkGraphETLProcessor } from './network_graph/network_graph_etl';
import { ProjectInfoClient } from './projects/project_info_client';
import type { Sink } from './sink';
import { UserDetailsETLProcessor } from './user_info/user_details_etl';
import { UserETLProcessor } from './user_info/user_etl';

export class GitLabETL {
  private readonly client: GitLabApiClient;
  private readonly logger: Logger;
  private readonly config: ETLConfig;
  private readonly sink: Sink;

  constructor(client: GitLabApiClient, logger: Logger, config: ETLConfig, sink: Sink) {
    this.client = client;
    this.logger = logger;
    this.config = config;
    this.sink = sink;
  }

  async run(): Promise<void> {
    this.logger.info('Starting GitLab ETL pipeline');

    const projectInfoClient = new ProjectInfoClient(this.client, new Logger('[Project Info Client]'), this.config);
    const groupInfoClient = new GroupInfoClient(this.client, new Logger('[Group Info Client]'), this.config);

    const dependencies = {
      client: this.client,
      config: this.config,
      sink: this.sink,
      // Every processor's output whatever the sink does with it, which is where a later one reads a sibling's.
      gathered: new Gathered(),
      projectInfoClient,
      groupInfoClient,
    };

    // First and on its own: the queries below are built from what it finds, and GraphQL rejects a whole query.
    const capabilityProcessor = new CapabilityETLProcessor({ ...dependencies, logger: new Logger('[Capabilities]') });
    const capabilities = await capabilityProcessor.process();

    const processors = [
      new UserETLProcessor({ ...dependencies, logger: new Logger('[User Info]') }),
      new GroupETLProcessor({
        ...dependencies,
        logger: new Logger('[Groups]'),
        // The epics processor takes this off the run, and nothing else reads it.
        published: false,
      }),
      new EpicETLProcessor({ ...dependencies, logger: new Logger('[Epics]'), capabilities }),
      new IssueETLProcessor({ ...dependencies, logger: new Logger('[Issues]'), capabilities }),
      ...MERGE_REQUEST_VARIANTS.map(
        (variant) =>
          new MergeRequestETLProcessor({
            ...dependencies,
            logger: new Logger(`[${variant.mrType} MRs]`),
            capabilities,
            variant,
          }),
      ),
      new NetworkGraphETLProcessor({
        ...dependencies,
        logger: new Logger('[Network Graph]'),
        capabilities,
        // Not a published capability: it decides which request the links arrive on, not whether they arrive.
        batchedIssueLinks: capabilityProcessor.batchedIssueLinks,
      }),
      new UserDetailsETLProcessor({ ...dependencies, logger: new Logger('[User Details]') }),
    ];

    for (const processor of processors) {
      await processor.process();
    }

    this.logger.success('ETL pipeline completed successfully');
  }
}

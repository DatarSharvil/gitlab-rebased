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
import { Gathered } from './gathered';
import type { Logger } from './logger';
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

    // First and on its own: the queries below are built from what it finds, and GraphQL rejects a whole query.
    const capabilityProcessor = new CapabilityETLProcessor({
      ...dependencies,
      logger: this.logger.prefixed('[Capabilities]'),
    });
    const capabilities = await capabilityProcessor.process();

    const processors = [
      new UserETLProcessor({ ...dependencies, logger: this.logger.prefixed('[User Info]') }),
      new GroupETLProcessor({
        ...dependencies,
        logger: this.logger.prefixed('[Groups]'),
        // The epics processor takes this off the run, and nothing else reads it.
        published: false,
      }),
      new EpicETLProcessor({ ...dependencies, logger: this.logger.prefixed('[Epics]'), capabilities }),
      new IssueETLProcessor({ ...dependencies, logger: this.logger.prefixed('[Issues]'), capabilities }),
      ...MERGE_REQUEST_VARIANTS.map(
        (variant) =>
          new MergeRequestETLProcessor({
            ...dependencies,
            logger: this.logger.prefixed(`[${variant.mrType} MRs]`),
            capabilities,
            variant,
          }),
      ),
      new NetworkGraphETLProcessor({
        ...dependencies,
        logger: this.logger.prefixed('[Network Graph]'),
        capabilities,
        // Not a published capability: it decides which request the links arrive on, not whether they arrive.
        batchedIssueLinks: capabilityProcessor.batchedIssueLinks,
      }),
      new UserDetailsETLProcessor({ ...dependencies, logger: this.logger.prefixed('[User Details]') }),
    ];

    for (const processor of processors) {
      await processor.process();
    }

    this.logger.success('ETL pipeline completed successfully');
  }
}

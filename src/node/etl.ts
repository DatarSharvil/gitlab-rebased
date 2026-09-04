import { mkdir } from 'node:fs/promises';
import { AssignedMRsETLProcessor } from './assigned_merge_requests/assigned_mrs_etl';
import { AuthoredMRsETLProcessor } from './authored_merge_requests/authored_mrs_etl';
import { CapabilityETLProcessor } from './capabilities/capabilities_etl';
import type { GitLabApiClient } from './client';
import type { ETLConfig } from './config';
import { EpicETLProcessor } from './epics/epics_etl';
import { GroupETLProcessor } from './groups/group_etl';
import { GroupInfoClient } from './groups/group_info_client';
import { IssueETLProcessor } from './issues/issue_etl';
import { Logger } from './logger';
import { NetworkGraphETLProcessor } from './network_graph/network_graph_etl';
import { ProjectInfoClient } from './projects/project_info_client';
import { ReviewedMRsETLProcessor } from './reviewed_merge_requests/reviewed_mrs_etl';
import { UserDetailsETLProcessor } from './user_info/user_details_etl';
import { UserETLProcessor } from './user_info/user_etl';

export class GitLabETL {
  private readonly client: GitLabApiClient;
  private readonly logger: Logger;
  private readonly config: ETLConfig;

  constructor(client: GitLabApiClient, logger: Logger, config: ETLConfig) {
    this.client = client;
    this.logger = logger;
    this.config = config;
  }

  async run(): Promise<void> {
    this.logger.info('Starting GitLab ETL pipeline');

    const projectInfoClient = new ProjectInfoClient(this.client, new Logger('[Project Info Client]'), this.config);
    const groupInfoClient = new GroupInfoClient(this.client, new Logger('[Group Info Client]'), this.config);

    await mkdir(this.config.outputPath, { recursive: true });

    // First, and on its own: the queries below are built from what it finds, and on an instance
    // without the enterprise fields GraphQL rejects the whole issues query rather than the field.
    const capabilities = await new CapabilityETLProcessor({
      client: this.client,
      logger: new Logger('[Capabilities]'),
      config: this.config,
      saveToDisk: true,
      projectInfoClient,
      groupInfoClient,
    }).process(undefined);

    const processors = [
      new UserETLProcessor({
        client: this.client,
        logger: new Logger('[User Info]'),
        config: this.config,
        saveToDisk: true,
        projectInfoClient,
        groupInfoClient,
      }),
      new GroupETLProcessor({
        client: this.client,
        logger: new Logger('[Groups]'),
        config: this.config,
        // The epics processor takes this off the chain, not off disk, and nothing else reads it.
        saveToDisk: false,
        projectInfoClient,
        groupInfoClient,
      }),
      new EpicETLProcessor({
        client: this.client,
        logger: new Logger('[Epics]'),
        config: this.config,
        saveToDisk: true,
        projectInfoClient,
        groupInfoClient,
        capabilities,
      }),
      new IssueETLProcessor({
        client: this.client,
        logger: new Logger('[Issues]'),
        config: this.config,
        saveToDisk: true,
        projectInfoClient,
        groupInfoClient,
        capabilities,
      }),
      new AssignedMRsETLProcessor({
        client: this.client,
        logger: new Logger('[Assigned MRs]'),
        config: this.config,
        saveToDisk: true,
        projectInfoClient,
        groupInfoClient,
        capabilities,
      }),
      new ReviewedMRsETLProcessor({
        client: this.client,
        logger: new Logger('[Reviewed MRs]'),
        config: this.config,
        saveToDisk: true,
        projectInfoClient,
        groupInfoClient,
        capabilities,
      }),
      new AuthoredMRsETLProcessor({
        client: this.client,
        logger: new Logger('[Authored MRs]'),
        config: this.config,
        saveToDisk: true,
        projectInfoClient,
        groupInfoClient,
        capabilities,
      }),
      new NetworkGraphETLProcessor({
        client: this.client,
        logger: new Logger('[Network Graph]'),
        config: this.config,
        saveToDisk: true,
        projectInfoClient,
        groupInfoClient,
        capabilities,
      }),
      new UserDetailsETLProcessor({
        client: this.client,
        logger: new Logger('[User Details]'),
        config: this.config,
        saveToDisk: true,
        projectInfoClient,
        groupInfoClient,
      }),
    ];

    let incomingData: unknown;

    for (const processor of processors) {
      incomingData = await processor.process(incomingData);
    }

    this.logger.success('ETL pipeline completed successfully');
  }
}

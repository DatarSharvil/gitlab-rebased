import { CapabilityETLProcessor, RunCapabilityETLProcessor } from '../capabilities/capabilities_etl';
import type { CallScope } from '../census';
import type { GitLabApiClient } from '../client';
import type { ETLConfig } from '../config';
import { ContributionETLProcessor } from '../contributions/contribution_etl';
import { EpicETLProcessor } from '../epics/epics_etl';
import { GroupETLProcessor } from '../groups/group_etl';
import { IssueETLProcessor } from '../issues/issue_etl';
import { type Approvals, type Enriched, MergeRequestETLProcessor } from '../merge_request/merge_request_etl';
import { MERGE_REQUEST_VARIANTS } from '../merge_request/merge_request_variants';
import type { Lookup, Verdicts } from '../publishability/verdicts';
import { PUBLISHED_FILES, type PublishedFile } from '../published_files';
import { UserDetailsETLProcessor } from '../user_info/user_details_etl';
import { UserETLProcessor } from '../user_info/user_etl';
import type { ETLProcessorOptions, Runnable } from './etl_processor';
import { Gathered, type Resuming } from './gathered';
import type { Logger } from './logger';
import { inRunOrder } from './run_order';
import type { Sink } from './sink';

export class GitLabETL {
  constructor(
    private readonly client: GitLabApiClient,
    private readonly logger: Logger,
    private readonly config: ETLConfig,
    private readonly sink: Sink,
    private readonly scope: CallScope,
    private readonly verdicts: Verdicts,
    private readonly resuming?: Resuming,
  ) {}

  async run(): Promise<void> {
    this.logger.info('Starting GitLab ETL pipeline');

    const gathered = new Gathered(this.resuming?.held);
    const held = new Set(this.resuming?.held.keys());
    const dependencies = {
      client: this.client,
      config: this.config,
      scope: this.scope,
      gathered,
      classifier: this.verdicts,
      lookup: this.verdicts.lookup,
      enriched: new Map(),
      approvals: held.has('contributions') ? undefined : new Map(),
    };

    for (const processor of inRunOrder(processorsFor(dependencies, this.logger), held)) {
      await processor.process();
      const { gathers: set } = processor;
      const records = gathered.take(set);

      if (PUBLISHED_FILES.includes(set as PublishedFile)) {
        await this.sink.write(set, records);
        this.logger.success(`Saved ${set} data`);
      }
      await this.resuming?.finished(set, records);
    }

    this.logger.success('ETL pipeline completed successfully');
  }
}

export const processorsFor = (
  dependencies: Omit<ETLProcessorOptions, 'logger'> & { lookup: Lookup; enriched: Enriched; approvals?: Approvals },
  logger: Logger,
): Runnable[] => [
  new CapabilityETLProcessor({ ...dependencies, logger: logger.prefixed('[Capabilities]') }),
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
  new ContributionETLProcessor({ ...dependencies, logger: logger.prefixed('[Contributions]') }),
  new RunCapabilityETLProcessor({ ...dependencies, logger: logger.prefixed('[Run Capabilities]') }),
  new UserDetailsETLProcessor({ ...dependencies, logger: logger.prefixed('[User Details]') }),
];

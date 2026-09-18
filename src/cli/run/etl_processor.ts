import type { z } from 'zod';
import type { CallScope } from '../census';
import type { GitLabApiClient } from '../client';
import type { ETLConfig } from '../config';
import type { GroupInfoClient } from '../groups/group_info_client';
import type { ProjectInfoClient } from '../projects/project_info_client';
import { type Bucketing, type Buckets, bucket, type Redaction } from '../publishability/buckets';
import { classify, type RecordFacts, type RecordKind, type Verdict } from '../publishability/privacy';
import { stripMarkupOpeners } from '../publishability/strip_markup';
import { describeUnreachable } from '../unreachable';
import type { Gathered } from './gathered';
import type { Logger } from './logger';
import type { Sink } from './sink';
import { describeTruncated } from './truncation';

export interface ETLProcessorOptions {
  client: GitLabApiClient;
  logger: Logger;
  config: ETLConfig;
  /** `groups` is gathered for the epics processor and published to nothing. */
  published?: boolean;
  sink: Sink;
  gathered: Gathered;
  projectInfoClient: ProjectInfoClient;
  groupInfoClient: GroupInfoClient;
  /** Whose call a request is. Supplied rather than reached for: only node has an async context. */
  scope: CallScope;
}

export abstract class ETLProcessor<TRawData, TProcessedData> {
  protected readonly client: GitLabApiClient;
  protected readonly logger: Logger;
  protected readonly config: ETLConfig;
  protected readonly published: boolean;
  protected readonly sink: Sink;
  protected readonly gathered: Gathered;
  protected readonly projectInfoClient: ProjectInfoClient;
  protected readonly groupInfoClient: GroupInfoClient;
  readonly #scope: CallScope;
  constructor(options: ETLProcessorOptions) {
    this.client = options.client;
    this.logger = options.logger;
    this.config = options.config;
    this.published = options.published ?? true;
    this.sink = options.sink;
    this.gathered = options.gathered;
    this.projectInfoClient = options.projectInfoClient;
    this.groupInfoClient = options.groupInfoClient;
    this.#scope = options.scope;
  }

  /** Here rather than at the call site: `etl.ts` knows the logger prefix, not the name the sink and census use. */
  process(): Promise<TProcessedData> {
    return this.#scope.run(this.getProcessorName(), () => this.#run());
  }

  async #run(): Promise<TProcessedData> {
    this.logger.info(`Starting ETL process for ${this.getProcessorName()}`);

    try {
      const validatedData = this.validate(this.#strip(await this.transform(await this.extract())));
      await this.load(validatedData);
      this.#reportLosses();
      return validatedData;
    } catch (error) {
      throw new Error(`Failed to process ${this.getProcessorName()}`, { cause: error });
    }
  }

  /** The job log is the only carrier: `run_capabilities.json` is five booleans written before any of this. */
  #reportLosses(): void {
    const messages = [
      describeUnreachable(this.client.unreachable.drain()),
      describeTruncated(this.client.truncated.drain()),
    ];

    for (const message of messages) {
      if (message !== undefined) {
        this.logger.warning(message);
      }
    }
  }

  /** The clients are bound here, not at the call site, so every processor reaches the same check order. */
  protected verdict(kind: RecordKind, facts: RecordFacts): Promise<Verdict> {
    return classify(kind, facts, this.projectInfoClient, this.groupInfoClient);
  }

  /** Reports the redactions here, so a processor cannot bucket its kind and forget what that withheld. */
  protected async buckets<Raw, Open, Redacted>(
    records: Raw[],
    bucketing: Bucketing<Raw, Open, Redacted>,
  ): Promise<Buckets<Open, Redacted>> {
    const { publicBucket, privateBucket, redactions } = await bucket(
      records,
      bucketing,
      (kind, facts) => this.verdict(kind, facts),
      { publicOnly: this.config.publicOnly },
    );
    this.report(redactions);

    return { publicBucket, privateBucket };
  }

  /** `logger.safe` withholds the line entirely under CI, which is where the job log is itself published. */
  protected report(redactions: Redaction[]): void {
    for (const { subject, reason } of redactions) {
      this.logger.safe(`Marking ${subject} as private: ${reason}`);
    }
  }

  /** The one refusal no `catch` can see: a `null` root field under a clean `200`, with no `errors` beside it. */
  protected reachable<T>(value: T | null | undefined): T | undefined {
    if (value === null || value === undefined) {
      this.client.unreachable.record('absent');
      return undefined;
    }
    return value;
  }

  // Before validate(), not after: stripping later would send bytes to a sink no schema has seen.
  #strip(data: TProcessedData): TProcessedData {
    const { value, fields, count } = stripMarkupOpeners(data);
    if (count > 0) {
      const where = fields.join(', ');
      this.logger.warning(`Removed a markup opener from ${count} ${this.getProcessorName()} value(s): ${where}`);
    }
    return value;
  }

  protected abstract getProcessorName(): string;
  protected abstract getSchema(): z.ZodObject;
  protected abstract extract(): Promise<TRawData>;
  protected abstract transform(data: TRawData): Promise<TProcessedData>;
  protected validate(data: TProcessedData): TProcessedData {
    this.logger.info(`Validating ${this.getProcessorName()} data`);
    const result = this.getSchema().safeParse(data);
    if (!result.success) {
      throw new Error(`Validation failed for ${this.getProcessorName()} data`, { cause: result.error });
    }
    this.logger.success(`Validation passed for ${this.getProcessorName()} data`);
    return result.data as TProcessedData;
  }

  protected async load(data: TProcessedData): Promise<void> {
    // Recorded whatever the destination: a later processor takes a sibling's output off the run, never off the sink.
    this.gathered.add(this.getProcessorName(), data);

    if (this.published) {
      await this.sink.write(this.getProcessorName(), data);
      this.logger.success(`Saved ${this.getProcessorName()} data`);
    }
  }
}

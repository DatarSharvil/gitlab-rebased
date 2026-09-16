import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { z } from 'zod';
import { processing } from './census';
import type { GitLabApiClient } from './client';
import type { ETLConfig } from './config';
import type { GroupInfoClient } from './groups/group_info_client';
import type { Logger } from './logger';
import type { ProjectInfoClient } from './projects/project_info_client';
import { type Bucketing, type Buckets, bucket, type Redaction } from './publishability/buckets';
import { classify, type RecordFacts, type RecordKind, type Verdict } from './publishability/privacy';
import { stripMarkupOpeners } from './publishability/strip_markup';
import { describeTruncated } from './truncation';
import { describeUnreachable } from './unreachable';

export interface ETLProcessorOptions {
  client: GitLabApiClient;
  logger: Logger;
  config: ETLConfig;
  saveToDisk?: boolean;
  projectInfoClient: ProjectInfoClient;
  groupInfoClient: GroupInfoClient;
}

export abstract class ETLProcessor<TRawData, TProcessedData, TIncomingData = unknown> {
  protected readonly client: GitLabApiClient;
  protected readonly logger: Logger;
  protected readonly config: ETLConfig;
  protected readonly saveToDisk: boolean;
  protected readonly projectInfoClient: ProjectInfoClient;
  protected readonly groupInfoClient: GroupInfoClient;
  constructor({ client, logger, config, saveToDisk = true, projectInfoClient, groupInfoClient }: ETLProcessorOptions) {
    this.client = client;
    this.logger = logger;
    this.config = config;
    this.saveToDisk = saveToDisk;
    this.projectInfoClient = projectInfoClient;
    this.groupInfoClient = groupInfoClient;
  }

  /** Here rather than at the call site: `etl.ts` knows the logger prefix, not the name disk and census use. */
  process(incomingData: TIncomingData): Promise<TProcessedData> {
    return processing(this.getProcessorName(), () => this.#run(incomingData));
  }

  async #run(incomingData: TIncomingData): Promise<TProcessedData> {
    this.logger.info(`Starting ETL process for ${this.getProcessorName()}`);

    try {
      const validatedData = this.validate(this.#strip(await this.transform(await this.extract(incomingData))));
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

  // Before validate(), not after: stripping later would put bytes on disk that no schema has seen.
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
  protected abstract extract(incomingData: TIncomingData): Promise<TRawData>;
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
    const outputPath = path.resolve(this.config.outputPath);
    if (this.saveToDisk) {
      await writeFile(path.join(outputPath, `${this.getProcessorName()}.json`), JSON.stringify(data, null, 2));
      this.logger.success(`Saved ${this.getProcessorName()} data to ${outputPath}`);
    }
  }
}

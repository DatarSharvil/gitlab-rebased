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
import type { Asking } from './batching';
import type { Gathered, GatheredRecords } from './gathered';
import type { Logger } from './logger';
import type { Sink } from './sink';
import { describeTruncated } from './truncation';

export interface Gathers {
  readonly set: keyof GatheredRecords;
  readonly schema: z.ZodObject;
  readonly published?: false;
}

export interface Runnable {
  readonly takes: readonly (keyof GatheredRecords)[];
  readonly gathers: Gathers;
  process(): Promise<unknown>;
}

export interface ETLProcessorOptions {
  client: GitLabApiClient;
  logger: Logger;
  config: ETLConfig;
  sink: Sink;
  gathered: Gathered;
  projectInfoClient: ProjectInfoClient;
  groupInfoClient: GroupInfoClient;
  scope: CallScope;
}

export abstract class ETLProcessor<TRawData, TProcessedData> {
  protected readonly client: GitLabApiClient;
  protected readonly logger: Logger;
  protected readonly config: ETLConfig;
  protected readonly sink: Sink;
  protected readonly projectInfoClient: ProjectInfoClient;
  protected readonly groupInfoClient: GroupInfoClient;
  readonly #gathered: Gathered;
  readonly #scope: CallScope;
  constructor(options: ETLProcessorOptions) {
    this.client = options.client;
    this.logger = options.logger;
    this.config = options.config;
    this.sink = options.sink;
    this.#gathered = options.gathered;
    this.projectInfoClient = options.projectInfoClient;
    this.groupInfoClient = options.groupInfoClient;
    this.#scope = options.scope;
  }

  abstract readonly takes: readonly (keyof GatheredRecords)[];

  abstract readonly gathers: Gathers;

  protected take<Taken extends this['takes'][number]>(name: Taken): GatheredRecords[Taken] {
    return this.#gathered.take(name);
  }

  process(): Promise<TProcessedData> {
    return this.#scope.run(this.gathers.set, () => this.#run());
  }

  async #run(): Promise<TProcessedData> {
    this.logger.info(`Starting ETL process for ${this.gathers.set}`);

    try {
      const validatedData = this.validate(this.#strip(await this.transform(await this.extract())));
      await this.load(validatedData);
      this.#reportLosses();
      return validatedData;
    } catch (error) {
      throw new Error(`Failed to process ${this.gathers.set}`, { cause: error });
    }
  }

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

  protected verdict(kind: RecordKind, facts: RecordFacts): Promise<Verdict> {
    return classify(kind, facts, this.projectInfoClient, this.groupInfoClient);
  }

  protected async buckets<Raw, Open, Redacted>(
    records: Raw[],
    bucketing: Bucketing<Raw, Open, Redacted>,
  ): Promise<Buckets<Open, Redacted>> {
    const { publicBucket, privateBucket, redactions } = await bucket(
      records,
      bucketing,
      (kind, facts) => this.verdict(kind, facts),
      { publicOnly: this.config.publicOnly, ref: (value) => this.logger.ref(value) },
    );
    this.report(redactions);

    return { publicBucket, privateBucket };
  }

  protected report(redactions: Redaction[]): void {
    for (const { subject, reason } of redactions) {
      this.logger.safe(`Marking ${subject} as private: ${reason}`);
    }
  }

  protected get asking(): Asking {
    return { client: this.client, logger: this.logger };
  }

  protected reachable<T>(value: T | null | undefined): T | undefined {
    if (value === null || value === undefined) {
      this.client.unreachable.record('absent');
      return undefined;
    }
    return value;
  }

  #strip(data: TProcessedData): TProcessedData {
    const { value, fields, count } = stripMarkupOpeners(data);
    if (count > 0) {
      const where = fields.join(', ');
      this.logger.warning(`Removed a markup opener from ${count} ${this.gathers.set} value(s): ${where}`);
    }
    return value;
  }

  protected abstract extract(): Promise<TRawData>;
  protected abstract transform(data: TRawData): Promise<TProcessedData>;
  protected validate(data: TProcessedData): TProcessedData {
    this.logger.info(`Validating ${this.gathers.set} data`);
    const result = this.gathers.schema.safeParse(data);
    if (!result.success) {
      throw new Error(`Validation failed for ${this.gathers.set} data`, { cause: result.error });
    }
    this.logger.success(`Validation passed for ${this.gathers.set} data`);
    return result.data as TProcessedData;
  }

  protected async load(data: TProcessedData): Promise<void> {
    this.#gathered.add(this.gathers.set, data);

    if (this.gathers.published ?? true) {
      await this.sink.write(this.gathers.set, data);
      this.logger.success(`Saved ${this.gathers.set} data`);
    }
  }
}

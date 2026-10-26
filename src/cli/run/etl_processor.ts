import { A_LIST } from '~/shared/bounds';
import type { CallScope } from '../census';
import type { GitLabApiClient } from '../client';
import type { ETLConfig } from '../config';
import {
  type Bucketing,
  type Buckets,
  bucket,
  type Fields,
  type Published,
  type Redaction,
} from '../publishability/buckets';
import type { Classifier } from '../publishability/privacy';
import { stripMarkupOpeners } from '../publishability/strip_markup';
import { describeUnreachable } from '../unreachable';
import type { Asking } from './batching';
import { type Gathered, type GatheredRecords, RECORD_SETS } from './gathered';
import type { Logger } from './logger';
import { describeTruncated } from './truncation';

export interface Runnable {
  readonly takes: readonly (keyof GatheredRecords)[];
  readonly gathers: keyof GatheredRecords;
  process(): Promise<unknown>;
}

export interface ETLProcessorOptions {
  client: GitLabApiClient;
  logger: Logger;
  config: ETLConfig;
  gathered: Gathered;
  classifier: Classifier;
  scope: CallScope;
}

export abstract class ETLProcessor<TRawData, TProcessedData> {
  protected readonly client: GitLabApiClient;
  protected readonly logger: Logger;
  protected readonly config: ETLConfig;
  protected readonly classifier: Classifier;
  readonly #gathered: Gathered;
  readonly #scope: CallScope;
  constructor(options: ETLProcessorOptions) {
    this.client = options.client;
    this.logger = options.logger;
    this.config = options.config;
    this.#gathered = options.gathered;
    this.classifier = options.classifier;
    this.#scope = options.scope;
  }

  abstract readonly takes: readonly (keyof GatheredRecords)[];

  abstract readonly gathers: keyof GatheredRecords;

  protected take<Taken extends this['takes'][number]>(name: Taken): GatheredRecords[Taken] {
    return this.#gathered.take(name);
  }

  process(): Promise<TProcessedData> {
    return this.#scope.run(this.gathers, () => this.#run());
  }

  async #run(): Promise<TProcessedData> {
    this.logger.info(`Starting ETL process for ${this.gathers}`);

    try {
      const validatedData = this.validate(this.#strip(await this.transform(await this.extract())));
      this.#gathered.add(this.gathers, validatedData);
      this.#reportLosses();
      return validatedData;
    } catch (error) {
      throw new Error(`Failed to process ${this.gathers}`, { cause: error });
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

  protected async buckets<Raw, F extends Fields>(
    records: Raw[],
    bucketing: Bucketing<Raw, F>,
  ): Promise<Buckets<Published<F, 'open'>, Published<F, 'redacted'>>> {
    const { publicBucket, privateBucket, redactions } = await bucket(records, bucketing, this.classifier, {
      publicOnly: this.config.publicOnly,
      ref: (value) => this.logger.ref(value),
    });
    this.report(redactions);

    return { publicBucket, privateBucket };
  }

  protected report(redactions: Redaction[]): void {
    for (const { subject, reason } of redactions) {
      this.logger.safe(`Marking ${subject} as private: ${reason}`);
    }
  }

  protected upToAList<T>(records: T[], newestFirst?: (one: T, other: T) => number): T[] {
    if (records.length <= A_LIST) return records;
    this.client.truncated.record(this.gathers.replaceAll('_', ' '));
    return (newestFirst ? [...records].sort(newestFirst) : records).slice(0, A_LIST);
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
      this.logger.warning(`Removed a markup opener from ${count} ${this.gathers} value(s): ${where}`);
    }
    return value;
  }

  protected abstract extract(): Promise<TRawData>;
  protected abstract transform(data: TRawData): Promise<TProcessedData>;
  protected validate(data: TProcessedData): TProcessedData {
    this.logger.info(`Validating ${this.gathers} data`);
    const result = RECORD_SETS[this.gathers].safeParse(data);
    if (!result.success) {
      throw new Error(`Validation failed for ${this.gathers} data`, { cause: result.error });
    }
    this.logger.success(`Validation passed for ${this.gathers} data`);
    return result.data as TProcessedData;
  }
}

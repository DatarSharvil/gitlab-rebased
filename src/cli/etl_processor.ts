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

  /**
   * The steps, run under this processor's name, so a census can say what each one cost. Here rather
   * than at the call site because this is where the name is: `etl.ts` gives each processor a logger
   * prefix — `[User Info]` — and never learns the name the file on disk and the census both use.
   */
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

  /**
   * Everything this step asked for and did not get, in the job log, because nothing else can carry
   * it: `run_capabilities.json` is five flat booleans written by the first processor, before any of
   * this happens, and a partial that says nothing is a crash that has learned to look like a
   * success. Two ways of not getting it — refused outright, and answered a page short.
   */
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

  /**
   * The privacy verdict on one record. The two clients are here rather than at the call site so
   * that every processor reaches the same check order through the same pair.
   */
  protected verdict(kind: RecordKind, facts: RecordFacts): Promise<Verdict> {
    return classify(kind, facts, this.projectInfoClient, this.groupInfoClient);
  }

  /**
   * Which bucket each of one kind's records belongs in, with this run's classifier bound and the
   * redaction log drained. A processor says how its kind buckets and cannot forget to report what
   * that withheld.
   */
  protected async buckets<Raw, Open, Redacted>(
    records: Raw[],
    bucketing: Bucketing<Raw, Open, Redacted>,
  ): Promise<Buckets<Open, Redacted>> {
    const { publicBucket, privateBucket, redactions } = await bucket(records, bucketing, (kind, facts) =>
      this.verdict(kind, facts),
    );
    this.report(redactions);

    return { publicBucket, privateBucket };
  }

  /**
   * What a bucketing withheld, in the one form a public job log may carry it. `logger.safe`
   * withholds the line entirely under CI, which is where the log is itself published.
   */
  protected report(redactions: Redaction[]): void {
    for (const { subject, reason } of redactions) {
      this.logger.safe(`Marking ${subject} as private: ${reason}`);
    }
  }

  /**
   * A root field a token may not read resolves `null` under a clean `200` with no `errors` entry,
   * so this is the one shape of a refusal that no `catch` can see. Every response interface types
   * such a field as nullable, which makes the compiler ask for this at each site.
   */
  protected reachable<T>(value: T | null | undefined): T | undefined {
    if (value === null || value === undefined) {
      this.client.unreachable.record('absent');
      return undefined;
    }
    return value;
  }

  // Before validate(), not after: validate() returns `result.data` and load() writes exactly that,
  // so stripping later would put bytes on disk that no schema has seen.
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

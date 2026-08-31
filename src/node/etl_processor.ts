import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { z } from 'zod';
import type { GitLabApiClient } from './client';
import type { ETLConfig } from './config';
import type { GroupInfoClient } from './groups/group_info_client';
import type { Logger } from './logger';
import type { ProjectInfoClient } from './projects/project_info_client';
import { stripMarkupOpeners } from './strip_markup';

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

  async process(incomingData: TIncomingData): Promise<TProcessedData> {
    this.logger.info(`Starting ETL process for ${this.getProcessorName()}`);

    try {
      const validatedData = this.validate(this.#strip(await this.transform(await this.extract(incomingData))));
      await this.load(validatedData);
      return validatedData;
    } catch (error) {
      throw new Error(`Failed to process ${this.getProcessorName()}`, { cause: error });
    }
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

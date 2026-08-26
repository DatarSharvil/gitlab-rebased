import { writeFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import type { GitLabApiClient } from "./client";
import type { ETLConfig } from "./config";
import type { GroupInfoClient } from "./groups/group_info_client";
import type { Logger } from "./logger";
import type { ProjectInfoClient } from "./projects/project_info_client";

export abstract class ETLProcessor<TRawData, TProcessedData, TIncomingData = unknown> {
    protected readonly client: GitLabApiClient;
    protected readonly logger: Logger;
    protected readonly config: ETLConfig;
    protected readonly saveToDisk: boolean;
    protected readonly projectInfoClient: ProjectInfoClient;
    protected readonly groupInfoClient: GroupInfoClient;
    constructor({
        client,
        logger,
        config,
        saveToDisk = true,
        projectInfoClient,
        groupInfoClient,
    }: {
        client: GitLabApiClient;
        logger: Logger;
        config: ETLConfig;
        saveToDisk?: boolean;
        projectInfoClient: ProjectInfoClient;
        groupInfoClient: GroupInfoClient;
    }) {
        this.client = client;
        this.logger = logger;
        this.config = config;
        this.saveToDisk = saveToDisk;
        this.projectInfoClient = projectInfoClient;
        this.groupInfoClient = groupInfoClient;
    }

    async process(incomingData: TIncomingData): Promise<TProcessedData | undefined> {
        this.logger.info(`Starting ETL process for ${this.getProcessorName()}`);

        const result = await this.extract(incomingData);
        if ("error" in result) {
            this.logger.error(`Error processing ${this.getProcessorName()}: ${result.error.message}`);
            return;
        }

        const transformedData = await this.transform(result.data);
        const validatedData = await this.validate(transformedData);
        if ("error" in validatedData) {
            this.logger.error(`Error validating ${this.getProcessorName()}: ${validatedData.error.message}`);
            throw validatedData.error;
        }
        await this.load(validatedData.data);
        return validatedData.data;
    }

    protected abstract getProcessorName(): string;
    protected abstract getSchema(): z.ZodObject;
    protected abstract extract(incomingData: TIncomingData): Promise<{ error: Error } | { data: TRawData }>;
    protected abstract transform(data: TRawData): Promise<TProcessedData>;
    protected async validate(data: TProcessedData): Promise<{ error: Error } | { data: TProcessedData }> {
        this.logger.info(`Validating ${this.getProcessorName()} data`);
        const result = this.getSchema().safeParse(data);
        if (!result.success) {
            this.logger.error(`Validation failed for ${this.getProcessorName()} data`);
            return { error: result.error };
        }
        this.logger.success(`Validation passed for ${this.getProcessorName()} data`);
        return { data: result.data as TProcessedData };
    }

    protected async load(data: TProcessedData): Promise<void> {
        const outputPath = path.join(process.cwd(), this.config.outputPath);
        if (this.saveToDisk) {
            await writeFile(path.join(outputPath, `${this.getProcessorName()}.json`), JSON.stringify(data, null, 2));
            this.logger.success(`Saved ${this.getProcessorName()} data to ${outputPath}`);
        }
    }
}

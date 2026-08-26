import { writeFile } from "node:fs/promises";
import path from "node:path";
import type { Logger } from "./logger";

export interface ETLConfig {
    token: string;
    instanceUrl: string;
    username: string;
    year: number;
    outputPath: string;
    projectPath: string;
}

export const saveToDotEnv = async (config: ETLConfig, logger: Logger) => {
    logger.info("Saving config to .env file");
    let dotEnv = "";
    const envObject = {
        PUBLIC_GITLAB_INSTANCE_URL: config.instanceUrl,
        PUBLIC_GITLAB_USERNAME: config.username,
        PUBLIC_GITLAB_YEAR: config.year,
        PUBLIC_GITLAB_OUTPUT_PATH: config.outputPath,
        PUBLIC_GITLAB_PROJECT_PATH: config.projectPath,
        PUBLIC_LAST_RUN_DATE: new Date().toISOString(),
    };
    for (const [key, value] of Object.entries(envObject)) {
        dotEnv += `${key}=${value}\n`;
    }

    await writeFile(path.join(process.cwd(), ".env"), dotEnv);
    logger.success("Config saved to .env file");
};

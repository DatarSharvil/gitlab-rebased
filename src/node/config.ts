import { writeFile } from "node:fs/promises";
import type { Logger } from "./logger";
import path from "node:path";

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
  const GITLAB_INSTANCE_URL = config.instanceUrl;
  const GITLAB_USERNAME = config.username;
  const GITLAB_YEAR = config.year;
  const GITLAB_OUTPUT_PATH = config.outputPath;
  const GITLAB_PROJECT_PATH = config.projectPath;
  const LAST_RUN_DATE = new Date().toISOString();
  const envObject = {
    GITLAB_INSTANCE_URL,
    GITLAB_USERNAME,
    GITLAB_YEAR,
    GITLAB_OUTPUT_PATH,
    GITLAB_PROJECT_PATH,
    LAST_RUN_DATE,
  };
  for (const [key, value] of Object.entries(envObject)) {
    dotEnv += `${key}=${value}\n`;
  }
  
  await writeFile(path.join(process.cwd(), ".env"), dotEnv);
  logger.success("Config saved to .env file");
};

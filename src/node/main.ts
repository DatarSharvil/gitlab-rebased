import chalk from "chalk";
import { Command } from "commander";
import figlet from "figlet";
import { pastel } from "gradient-string";
import { GitLabApiClient } from "./client";
import { saveToDotEnv, type ETLConfig } from "./config";
import { GitLabETL } from "./etl";
import { logger } from "./logger";

const program = new Command();


console.log(
	pastel.multiline(
		figlet.textSync("GitLab Wrapped", {
			font: "Standard",
			horizontalLayout: "full",
		}),
	),
);
logger.pastel("Your year on GitLab, wrapped up nicely 🎁\n");

const programOptions = {
	USER_NAME: "username",
	INSTANCE: "instanceUrl",
	YEAR: "year",
	OUTPUT: "outputPath",
	TOKEN: "token",
	UNSAFE_MODE: "unsafeMode",
} satisfies Record<string, keyof ETLConfig>;

program
	.name("gitlab-wrapped")
	.description("CLI to fetch GitLab Statistics")
	.version("0.0.1")
	.requiredOption(`-u, --${programOptions.USER_NAME} <username>`, "GitLab username to fetch stats for")
	.option(`-i, --${programOptions.INSTANCE} <instance>`, "GitLab instance to fetch stats for", "https://gitlab.com")
	.option(`-y, --${programOptions.YEAR} <year>`,
			"Year to fetch stats for", (value) => value?.trim() || new Date().getFullYear().toString(),
			new Date().getFullYear().toString()
	)
	.option(`-o, --${programOptions.OUTPUT} <path>`, "Output path for stats JSON", "tmp")
	.option(`-t, --${programOptions.TOKEN} <token>`, "GitLab API token", process.env.GITLAB_ACCESS_TOKEN || process.env.GITLAB_TOKEN)
	.option(`--${programOptions.UNSAFE_MODE} <unsafeMode>`, "Unsafe mode", process.env.GITLAB_UNSAFE_MODE === "true");

program.parse();

const options = program.opts<ETLConfig>();


if (!options.token) {
	console.error("Error: GitLab API token is required. Set GITLAB_TOKEN environment variable or use --token option.");
	process.exit(1);
}

logger.info(
	`Fetching stats for ${chalk.green(options.username)} on ${chalk.green(
		options.instanceUrl,
	)} for ${chalk.green(options.year)}`,
);

logger.info(`Output is saved to ${chalk.green(options.outputPath)}`);

logger.info(`Using token starting with ${chalk.green(options.token.slice(0, 5))}...`);

if (options.unsafeMode) {
	logger.warning("UNSAFE MODE IS ENABLED. THIS WILL MARK ALL DATA AS PUBLIC.");
}

const client = new GitLabApiClient(options.token, options.instanceUrl, logger);
const etl = new GitLabETL(client, logger, options);

// This allows Astro to read the .env file for build time variables
await saveToDotEnv(options, logger);

await etl.run();
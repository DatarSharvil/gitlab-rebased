import chalk from "chalk";
import { pastel } from "gradient-string";

export class Logger {
	constructor(private readonly prefix?: string) {}

	private getTimestamp(): string {
		return new Date().toISOString().split("T")[1].split(".")[0];
	}

	private formatMessage(message: string): string {
		return `${chalk.gray(`[${this.getTimestamp()}]`)} ${message}`;
	}

	info(message: string): void {
		console.log(this.formatMessage(`${chalk.blue("ℹ")} ${this.prefix ? `${this.prefix} ` : ""}${message}`));
	}

	success(message: string): void {
		console.log(this.formatMessage(`${chalk.green("✔")} ${this.prefix ? `${this.prefix} ` : ""}${message}`));
	}

	warning(message: string): void {
		console.log(this.formatMessage(`${chalk.yellow("⚠")} ${this.prefix ? `${this.prefix} ` : ""}${message}`));
	}

	error(message: string): void {
		console.error(this.formatMessage(`${chalk.red("✖")} ${this.prefix ? `${this.prefix} ` : ""}${message}`));
	}

	debug(message: string): void {
		console.log(this.formatMessage(`${chalk.gray("🐛")} ${this.prefix ? `${this.prefix} ` : ""}${message}`));
	}
  
  safe(message: string): void {
    if (process.env.CI) {
      return;
		}
		console.log(this.formatMessage(`${this.prefix ? `${this.prefix} ` : ""}${message}`));
	}

	pastel(message: string): void {
		console.log(this.formatMessage(pastel(message)));
	}
}

export const logger = new Logger();

/**
 * Render a project, group or merge request reference for a log line.
 *
 * A CI job log is readable by anyone who can read the project, and this tool is
 * designed to be forked and run in public projects. A path names work the reader
 * may not be entitled to see, so it is withheld under CI. Locally it is the
 * whole point of the log line, so it is kept.
 *
 * Use this rather than `Logger#safe` whenever the line reports a failure:
 * `safe` withholds the entire message, which would leave a CI run with no
 * evidence that anything went wrong.
 */
export const loggableRef = (ref: string | number | null | undefined): string => {
	if (process.env.CI) {
		return "<withheld>";
	}
	return String(ref ?? "unknown");
};

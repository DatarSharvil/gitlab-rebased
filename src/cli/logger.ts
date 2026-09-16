import chalk from 'chalk';
import { pastel } from 'gradient-string';

/**
 * What a run narrates itself to. An interface rather than the writer below it, so `prefixed` is a
 * member no implementer inherits, and none can answer it with a logger louder than the run's own.
 * `pastel` is not here: the banner is a terminal's, and only the command line prints one.
 */
export interface Logger {
  info(message: string): void;
  success(message: string): void;
  warning(message: string): void;
  error(message: string): void;
  /** Progress chatter, withheld entirely wherever the log is itself published. */
  safe(message: string): void;
  /** The logger one step of a run narrates itself under. */
  prefixed(prefix: string): Logger;
}

export class ConsoleLogger implements Logger {
  constructor(private readonly prefix?: string) {}

  prefixed(prefix: string): Logger {
    return new ConsoleLogger(prefix);
  }

  private getTimestamp(): string {
    return new Date().toISOString().split('T')[1].split('.')[0];
  }

  private formatMessage(message: string): string {
    return `${chalk.gray(`[${this.getTimestamp()}]`)} ${message}`;
  }

  info(message: string): void {
    console.log(this.formatMessage(`${chalk.blue('ℹ')} ${this.prefix ? `${this.prefix} ` : ''}${message}`));
  }

  success(message: string): void {
    console.log(this.formatMessage(`${chalk.green('✔')} ${this.prefix ? `${this.prefix} ` : ''}${message}`));
  }

  warning(message: string): void {
    console.log(this.formatMessage(`${chalk.yellow('⚠')} ${this.prefix ? `${this.prefix} ` : ''}${message}`));
  }

  error(message: string): void {
    console.error(this.formatMessage(`${chalk.red('✖')} ${this.prefix ? `${this.prefix} ` : ''}${message}`));
  }

  safe(message: string): void {
    if (process.env.CI) {
      return;
    }
    console.log(this.formatMessage(`${this.prefix ? `${this.prefix} ` : ''}${message}`));
  }

  pastel(message: string): void {
    console.log(this.formatMessage(pastel(message)));
  }
}

export const logger = new ConsoleLogger();

// A cycle guard, not a display limit: real chains run four deep, and it says so when it stops.
export const MAX_CAUSE_DEPTH = 10;

export const errorChain = (error: unknown): string[] => {
  const lines: string[] = [];
  let current = error;

  while (current !== undefined && current !== null && lines.length < MAX_CAUSE_DEPTH) {
    lines.push(current instanceof Error ? current.message : String(current));
    current = current instanceof Error ? current.cause : undefined;
  }

  const chain = lines.map((line, depth) => (depth === 0 ? line : `${'  '.repeat(depth)}caused by: ${line}`));

  if (current !== undefined && current !== null) {
    chain.push(`${'  '.repeat(lines.length)}... chain continues past ${MAX_CAUSE_DEPTH} causes`);
  }

  return chain;
};

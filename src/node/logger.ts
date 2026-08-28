import chalk from 'chalk';
import { pastel } from 'gradient-string';

export class Logger {
  constructor(private readonly prefix?: string) {}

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

  debug(message: string): void {
    console.log(this.formatMessage(`${chalk.gray('🐛')} ${this.prefix ? `${this.prefix} ` : ''}${message}`));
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

export const logger = new Logger();

export const loggableRef = (ref: string | number | null | undefined): string => {
  if (process.env.CI) {
    return '<withheld>';
  }
  return String(ref ?? 'unknown');
};

/**
 * Unwinds an error's `cause` chain into one line each — which processor, which request, and what
 * the server actually said. Without it that reads as a raw V8 stack under thousands of log lines.
 */
export const errorChain = (error: unknown): string[] => {
  const lines: string[] = [];
  let current = error;

  while (current !== undefined && current !== null && lines.length < 10) {
    lines.push(current instanceof Error ? current.message : String(current));
    current = current instanceof Error ? current.cause : undefined;
  }

  return lines.map((line, depth) => (depth === 0 ? line : `${'  '.repeat(depth)}caused by: ${line}`));
};

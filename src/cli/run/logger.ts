import chalk from 'chalk';
import { pastel } from 'gradient-string';
import { type LogReader, loggableRef } from '../publishability/loggable_ref';

export interface Logger {
  info(message: string): void;
  success(message: string): void;
  warning(message: string): void;
  error(message: string): void;
  safe(message: string): void;
  ref(value: string | number | null | undefined): string;
  prefixed(prefix: string): Logger;
}

export const commandLineReader = (env: Record<string, string | undefined> = process.env): LogReader =>
  env.CI ? 'other' : 'owner';

export class ConsoleLogger implements Logger {
  constructor(
    private readonly reader: LogReader = 'other',
    private readonly prefix?: string,
  ) {}

  prefixed(prefix: string): Logger {
    return new ConsoleLogger(this.reader, prefix);
  }

  ref(value: string | number | null | undefined): string {
    return loggableRef(value, this.reader);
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
    if (this.reader !== 'owner') {
      return;
    }
    console.log(this.formatMessage(`${this.prefix ? `${this.prefix} ` : ''}${message}`));
  }

  pastel(message: string): void {
    console.log(this.formatMessage(pastel(message)));
  }
}

export const logger = new ConsoleLogger(commandLineReader());

export const MAX_CAUSE_DEPTH = 10;

export const errorChain = (error: unknown): string[] => {
  const lines: string[] = [];
  let current = error;
  let visited = 0;

  while (current !== undefined && current !== null && visited < MAX_CAUSE_DEPTH) {
    const said = current instanceof Error ? current.message : String(current);

    if (said !== '' || lines.length === 0) lines.push(said);
    visited += 1;
    current = current instanceof Error ? current.cause : undefined;
  }

  const chain = lines.map((line, depth) => (depth === 0 ? line : `${'  '.repeat(depth)}caused by: ${line}`));

  if (current !== undefined && current !== null) {
    chain.push(`${'  '.repeat(lines.length)}... chain continues past ${MAX_CAUSE_DEPTH} causes`);
  }

  return chain;
};

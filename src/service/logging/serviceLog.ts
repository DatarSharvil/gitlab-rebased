import { loggableRef } from '~/cli/publishability/loggable_ref';
import { errorChain, type Logger } from '~/cli/run/logger';
import { correlationId } from './correlation';

/** Of the names Cloud Logging reads a JSON line's `severity` as, the ones anything here writes. */
export type Severity = 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR';

export type Fields = Readonly<Record<string, string | number | undefined>>;

export interface ServiceLog extends Logger {
  at(severity: Severity, message: string, fields?: Fields): void;
  failed(message: string, cause: unknown, fields?: Fields): void;
  prefixed(prefix: string): ServiceLog;
}

type Writing = (line: string) => void;

const prefixedLog = (write: Writing, now: () => Date, prefix: string): ServiceLog => {
  const at = (severity: Severity, message: string, fields: Fields = {}): void => {
    write(
      JSON.stringify({
        ...fields,
        time: now().toISOString(),
        severity,
        message: `${prefix}${message}`,
        correlation_id: correlationId(),
      }),
    );
  };

  return {
    at,
    info: (message) => at('INFO', message),
    success: (message) => at('INFO', message),
    warning: (message) => at('WARNING', message),
    error: (message) => at('ERROR', message),
    failed: (message, cause, fields = {}) =>
      at('ERROR', message, {
        ...fields,
        error_type: cause instanceof Error ? cause.name : typeof cause,
        error_message: errorChain(cause).join('\n'),
      }),
    safe: () => undefined,
    ref: (value) => loggableRef(value, 'other'),
    prefixed: (under) => prefixedLog(write, now, `${prefix}${under} `),
  };
};

export const serviceLog = (
  write: Writing = (line) => void process.stdout.write(`${line}\n`),
  now: () => Date = () => new Date(),
): ServiceLog => prefixedLog(write, now, '');

export const log = serviceLog();

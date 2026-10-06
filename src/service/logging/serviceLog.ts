import { loggableRef } from '~/cli/publishability/loggable_ref';
import { errorChain, type Logger } from '~/cli/run/logger';
import { correlationId } from './correlation';
import { type EventName, type Events, type Failure, SEVERITIES, type Severity } from './events';

/** TypeScript rejects an undeclared property on an object literal alone, not on one built elsewhere. */
type Exact<Declared, Given> = Given & Record<Exclude<keyof Given, keyof Declared>, never>;

export interface ServiceLog {
  write<Name extends EventName, Given extends Events[Name]>(event: Name, fields: Exact<Events[Name], Given>): void;
}

const severityOf = <Name extends EventName>(event: Name, fields: Events[Name]): Severity => {
  const severity: Severity | ((fields: Events[Name]) => Severity) = SEVERITIES[event];

  return typeof severity === 'function' ? severity(fields) : severity;
};

const COLOURED = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');
const ADDRESS = /\b(https?:\/\/[^\s/?#]+)[^\s]*/g;
/** How `@astrojs/node` names the request a failure was met in: its path, which here spells a username. */
const RENDERING = /\b(render(?:ing)?) \/\S*/g;

export const scrubbed = (text: string): string =>
  text.replace(COLOURED, '').replace(ADDRESS, '$1').replace(RENDERING, '$1 <withheld>');

export const failureOf = (cause: unknown): Failure => ({
  error_type: cause instanceof Error ? cause.name : typeof cause,
  error_message: scrubbed(errorChain(cause).join('\n')),
});

export const serviceLog = (
  write: (line: string) => void = (line) => void process.stdout.write(`${line}\n`),
  now: () => Date = () => new Date(),
): ServiceLog => ({
  write: (event, fields) => {
    write(
      JSON.stringify({
        ...fields,
        time: now().toISOString(),
        severity: severityOf(event, fields),
        message: event,
        correlation_id: correlationId(),
      }),
    );
  },
});

export const log = serviceLog();

export const SAYS_NOTHING: Logger = {
  info: () => undefined,
  success: () => undefined,
  warning: () => undefined,
  error: () => undefined,
  safe: () => undefined,
  ref: (value) => loggableRef(value, 'other'),
  prefixed: () => SAYS_NOTHING,
};

import { loggableRef } from '../publishability/loggable_ref';
import type { Logger } from '../run/logger';

export interface SilentLogger extends Logger {
  readonly errors: string[];
  readonly warnings: string[];
  prefixed(prefix: string): SilentLogger;
}

export const silentLogger = (): SilentLogger => {
  const errors: string[] = [];
  const warnings: string[] = [];
  const silent: SilentLogger = {
    errors,
    warnings,
    info: () => {},
    success: () => {},
    warning: (message) => {
      warnings.push(message);
    },
    error: (message) => {
      errors.push(message);
    },
    safe: () => {},
    ref: (value) => loggableRef(value, 'other'),
    prefixed: () => silent,
  };

  return silent;
};

import type { Logger } from '../run/logger';

export interface SilentLogger extends Logger {
  /** What a suite asserting on a refusal reads, rather than a console nobody is watching. */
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
    // Itself, so a prefixed step of a quiet run is not the one line a suite ends up printing.
    prefixed: () => silent,
  };

  return silent;
};

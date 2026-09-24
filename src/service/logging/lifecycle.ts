import { signInOffered } from '../authorising/registration';
import { gateSet } from '../gating/gate';
import { exposeMetrics } from '../metrics/exposing';
import { endTracing, startTracing } from '../tracing/exporting';
import type { Events } from './events';
import { log } from './serviceLog';

const SIGNALS = ['SIGTERM', 'SIGINT'] as const;

const stopping = (signal: NodeJS.Signals): void => {
  for (const each of SIGNALS) process.off(each, stopping);
  log.write('Service stopping', { signal });
  // Raised again with nothing listening, Node ends the process as it would have with no handler.
  void endTracing().then(() => process.kill(process.pid, signal));
};

const startedWith = (env?: Record<string, string | undefined>): Events['Service started'] => {
  const signIn = signInOffered(env);
  const gate = gateSet(env);

  return {
    sign_in: 'application' in signIn ? 'offered' : 'withheld',
    sign_in_why_not: 'whyNot' in signIn ? signIn.whyNot : undefined,
    gate: gate === undefined ? 'off' : 'refused' in gate ? 'refused' : 'on',
    gate_why_not: gate !== undefined && 'refused' in gate ? gate.refused : undefined,
  };
};

export const serviceStarted = (env?: Record<string, string | undefined>): void => {
  for (const signal of SIGNALS) {
    if (!process.listeners(signal).includes(stopping)) process.on(signal, stopping);
  }
  exposeMetrics(env);
  startTracing(env);
  log.write('Service started', startedWith(env));
};

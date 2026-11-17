import { signInOffered } from '../authorising/registration';
import { exposeMetrics } from '../metrics/exposing';
import { gateSet } from '../operator/gate';
import { publishesChecked } from '../publish/checking';
import { runsForgotten } from '../running/forgetting';
import { runsResumed, runsStopped } from '../running/queue';
import { gathersInTheBrowser } from '../serving/mode';
import { type ServiceAccount, serviceAccountIn, warnBeforeExpiry } from '../serving/serviceAccount';
import { sessionsLapsed } from '../session/lapsing';
import type { Events } from './events';
import { log } from './serviceLog';

const SIGNALS = ['SIGTERM', 'SIGINT'] as const;

const stopping = (signal: NodeJS.Signals): void => {
  for (const each of SIGNALS) process.off(each, stopping);
  log.write('Service stopping', { signal });
  // Raised again with nothing listening, Node ends the process as it would have with no handler.
  void runsStopped().finally(() => process.kill(process.pid, signal));
};

const startedWith = (account: ServiceAccount, env?: Record<string, string | undefined>): Events['Service started'] => {
  const signIn = signInOffered(env);
  const gate = gateSet(env);

  return {
    sign_in: 'application' in signIn ? 'offered' : 'withheld',
    sign_in_why_not: 'whyNot' in signIn ? signIn.whyNot : undefined,
    gate: gate === undefined ? 'off' : 'refused' in gate ? 'refused' : 'on',
    gate_why_not: gate !== undefined && 'refused' in gate ? gate.refused : undefined,
    publish_check: publishesChecked(env) ? 'on' : 'off',
    browser_gather: gathersInTheBrowser(env) ? 'on' : 'off',
    service_account: 'withheld' in account ? 'withheld' : 'offered',
    service_account_why_not: 'withheld' in account ? account.withheld : undefined,
    service_account_detail: 'withheld' in account ? account.detail : undefined,
  };
};

export const serviceStarted = async (env?: Record<string, string | undefined>, send?: typeof fetch): Promise<void> => {
  for (const signal of SIGNALS) {
    if (!process.listeners(signal).includes(stopping)) process.on(signal, stopping);
  }
  exposeMetrics(env);

  const account = await serviceAccountIn(env, send);

  log.write('Service started', startedWith(account, env));
  warnBeforeExpiry(account);
  void sessionsLapsed();
  void runsForgotten();
  await runsResumed();
};

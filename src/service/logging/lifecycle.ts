import { signInOffered } from '../authorising/registration';
import { gateSet } from '../gating/gate';
import { exposeMetrics } from '../metrics/exposing';
import { publishesChecked } from '../publish/checking';
import { runsResumed, runsStopped } from '../running/queue';
import { type ServiceAccount, serviceAccountIn, warnBeforeExpiry } from '../serving/serviceAccount';
import { modeIn } from '../serving/sides';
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
    browser_gather: modeIn(env).browserGather ? 'on' : 'off',
    private_side: modeIn(env).privateSide ? 'on' : 'off',
    service_account: 'withheld' in account ? 'withheld' : 'offered',
    service_account_why_not: 'withheld' in account ? account.withheld : undefined,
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
  await runsResumed();
};

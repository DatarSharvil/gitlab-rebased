import { signInOffered } from '../authorising/registration';
import { exposeMetrics } from '../metrics/exposing';
import { gateSet } from '../operator/gate';
import { RESUMES_EVERY_MS, runsStopped, theRunQueue } from '../running/queue';
import { type ServiceAccount, serviceAccountIn, warnBeforeExpiry } from '../serving/serviceAccount';
import { theStore } from '../serving/store';
import type { Events } from './events';
import { theStoreHealth } from './health';
import { log } from './serviceLog';

const LAPSES_EVERY_MS = 600_000;

const FORGETS_EVERY_MS = 3_600_000;

const KEPT_FOR_MS = 30 * 86_400_000;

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
    service_account: 'withheld' in account ? 'withheld' : 'offered',
    service_account_why_not: 'withheld' in account ? account.withheld : undefined,
    service_account_detail: 'withheld' in account ? account.detail : undefined,
  };
};

export const repeating = async (everyMs: number, chore: () => Promise<unknown>): Promise<void> => {
  setTimeout(() => void repeating(everyMs, chore), everyMs).unref();
  await Promise.resolve()
    .then(chore)
    .catch((cause: unknown) => theStoreHealth.failed(cause));
};

export const serviceStarted = async (env?: Record<string, string | undefined>, send?: typeof fetch): Promise<void> => {
  for (const signal of SIGNALS) {
    if (!process.listeners(signal).includes(stopping)) process.on(signal, stopping);
  }
  exposeMetrics(env);

  const account = await serviceAccountIn(env, send);

  log.write('Service started', startedWith(account, env));
  warnBeforeExpiry(account);
  void repeating(LAPSES_EVERY_MS, () => theStore().lapse(Date.now()));
  void repeating(FORGETS_EVERY_MS, async () => {
    const [store, before] = [theStore(), Date.now() - KEPT_FOR_MS];

    await store.forgetRuns(before);
    await store.closeSeasons(before);
  });
  // Cloud Run starts a new revision's instance before it stops the old one, which records its runs as stopped then.
  await repeating(RESUMES_EVERY_MS, async () => (await theRunQueue())?.resume());
};

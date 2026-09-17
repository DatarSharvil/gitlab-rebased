import { errorChain, logger } from '~/cli/logger';
import type { Application } from './authorisation';

/**
 * The instance a viewer signs in to, and the application registered on it. Neither is a `PUBLIC_`
 * variable: those are the fork build's, they name the run a fork was built for, and a service
 * reading one would answer for whoever it happened to be built by. Registering an application
 * cannot be done from a browser and has to be done per instance, so the deployment is asked.
 */
const INSTANCE_URL = 'REBASED_INSTANCE_URL';
const CLIENT_ID = 'REBASED_OAUTH_CLIENT_ID';

const anAddress = (instanceUrl: string): string => {
  const url = new URL(instanceUrl);

  if (!['http:', 'https:'].includes(url.protocol)) throw new Error(`${INSTANCE_URL} is on no scheme a browser follows`);
  if (url.search || url.hash || url.username || url.password) {
    throw new Error(`${INSTANCE_URL} carries more than the address an endpoint can be hung off`);
  }
  // The path is kept — a self-managed instance can be served from under one — and the trailing
  // slash dropped, or every endpoint hung off this is `//oauth/...`.
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
};

/**
 * The application sign-in goes through, or nothing where the deployment registered none — which is
 * a service that serves reports and offers no sign-in, rather than one that fails to answer. A
 * variable that is set and unusable is the other case, and fails: the operator meant to set it.
 */
export const applicationIn = (env: Record<string, string | undefined> = process.env): Application | undefined => {
  const instanceUrl = env[INSTANCE_URL]?.trim();
  const clientId = env[CLIENT_ID]?.trim();

  if (!instanceUrl || !clientId) return undefined;
  try {
    return { instanceUrl: anAddress(instanceUrl), clientId };
  } catch (cause) {
    throw new Error(`${INSTANCE_URL} is not an instance to sign in to: ${instanceUrl}`, { cause });
  }
};

const read = (): { readonly application?: Application } => {
  try {
    return { application: applicationIn() };
  } catch (cause) {
    // The log rather than the response: sign-in is additive, and a service that stopped serving
    // reports over a variable about signing in turns a mistake about signing in into one about
    // reports. An operator set that variable from the machine this log is on.
    for (const line of errorChain(cause)) logger.error(line);
    return {};
  }
};

/**
 * Read once for the process rather than per request, the variables not changing under a running
 * server — which is also what keeps a deployment that got one wrong from saying so on every
 * request it answers.
 */
let offered: { readonly application?: Application } | undefined;

/** What a route may offer, which is nothing where the variables name nothing it can use. */
export const applicationOffered = (): Application | undefined => {
  offered ??= read();
  return offered.application;
};

import { errorChain, logger } from '~/cli/run/logger';
import type { Application } from './authorisation';

const INSTANCE_URL = 'REBASED_INSTANCE_URL';
const CLIENT_ID = 'REBASED_OAUTH_CLIENT_ID';

const anAddress = (instanceUrl: string): string => {
  const url = new URL(instanceUrl);

  if (!['http:', 'https:'].includes(url.protocol)) throw new Error(`${INSTANCE_URL} is on no scheme a browser follows`);
  if (url.search || url.hash || url.username || url.password) {
    throw new Error(`${INSTANCE_URL} carries more than the address an endpoint can be hung off`);
  }
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
};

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
    const application = applicationIn();

    // In the log and never in the page: a reader who cannot sign in is owed no variable name.
    if (application === undefined) logger.info(`No sign-in offered: set ${INSTANCE_URL} and ${CLIENT_ID} for one.`);
    return { application };
  } catch (cause) {
    for (const line of errorChain(cause)) logger.error(line);
    return {};
  }
};

let offered: { readonly application?: Application } | undefined;

/** What a route may offer, which is nothing where the variables name nothing it can use. */
export const applicationOffered = (): Application | undefined => {
  offered ??= read();
  return offered.application;
};

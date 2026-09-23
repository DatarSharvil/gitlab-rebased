import { failureOf } from '../logging/serviceLog';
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

export type SignIn = { readonly application: Application } | { readonly whyNot: string };

export const signInOffered = (env: Record<string, string | undefined> = process.env): SignIn => {
  try {
    const application = applicationIn(env);

    return application === undefined ? { whyNot: `Set ${INSTANCE_URL} and ${CLIENT_ID} for one.` } : { application };
  } catch (cause) {
    return { whyNot: failureOf(cause).error_message };
  }
};

let offered: SignIn | undefined;

/** What a route may offer, which is nothing where the variables name nothing it can use. */
export const applicationOffered = (): Application | undefined => {
  offered ??= signInOffered();
  return 'application' in offered ? offered.application : undefined;
};

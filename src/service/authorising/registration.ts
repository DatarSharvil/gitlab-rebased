import { failureOf } from '../logging/serviceLog';
import { sealingIn } from '../session/sealing';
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

export const instanceIn = (env: Record<string, string | undefined> = process.env): string | undefined => {
  const instanceUrl = env[INSTANCE_URL]?.trim();

  if (!instanceUrl) return undefined;
  try {
    return anAddress(instanceUrl);
  } catch (cause) {
    throw new Error(`${INSTANCE_URL} is not an instance's address: ${instanceUrl}`, { cause });
  }
};

export const applicationIn = (env: Record<string, string | undefined> = process.env): Application | undefined => {
  const clientId = env[CLIENT_ID]?.trim();
  const instanceUrl = clientId ? instanceIn(env) : undefined;

  return instanceUrl === undefined || !clientId ? undefined : { instanceUrl, clientId };
};

export type SignIn = { readonly application: Application } | { readonly whyNot: string };

export const signInOffered = (env: Record<string, string | undefined> = process.env): SignIn => {
  try {
    const application = applicationIn(env);
    const sealing = sealingIn(env);

    if (application === undefined) return { whyNot: `Set ${INSTANCE_URL} and ${CLIENT_ID} for one.` };
    return 'whyNot' in sealing ? sealing : { application };
  } catch (cause) {
    return { whyNot: failureOf(cause).error_message };
  }
};

let offered: SignIn | undefined;

export const applicationOffered = (): Application | undefined => {
  offered ??= signInOffered();
  return 'application' in offered ? offered.application : undefined;
};

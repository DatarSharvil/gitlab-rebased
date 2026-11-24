import { usernameKey } from '~/shared/usernames';
import { applicationOffered } from '../authorising/registration';
import { theRunQueue } from '../running/queue';
import { theServiceAccount } from '../serving/serviceAccount';
import { theStore } from '../serving/store';
import { type Signing, sessionOf } from '../session/signing';
import { operatorsIn, passwordHeld } from './gate';
import type { Admitting, Operating, Running } from './operating';

export const operatorOf = (signing: Signing, env: Record<string, string | undefined> = process.env): Operating => {
  const listed = operatorsIn(env);

  return async (request, { afresh } = {}) => {
    const session = await sessionOf(request, signing, { afresh });

    if (session === undefined) return 'nobody';
    if (session === 'unanswered') return 'unanswered';
    return listed.has(usernameKey(session.looking.viewer.username)) ? 'operator' : 'nobody';
  };
};

export const theAdmitting = (): Admitting => ({
  password: passwordHeld(),
  operator: operatorOf({ application: applicationOffered(), sessions: theStore() }),
});

export const theRunning = async (): Promise<Running | undefined> => {
  const account = await theServiceAccount();
  const queue = await theRunQueue();

  return queue === undefined || 'withheld' in account ? undefined : { queue, instanceUrl: account.instanceUrl };
};

import { usernameKey } from '~/shared/usernames';
import { applicationOffered } from '../authorising/registration';
import { theStore } from '../serving/store';
import { type Signing, sessionOf } from '../session/signing';
import { passwordHeld } from './gate';
import type { Admitting, Operating } from './operating';

const OPERATORS = 'REBASED_OPERATORS';

const LISTED = /[\s,]+/;

export const operatorOf = (signing: Signing, env: Record<string, string | undefined> = process.env): Operating => {
  const listed = new Set(
    (env[OPERATORS] ?? '')
      .split(LISTED)
      .filter((one) => one !== '')
      .map(usernameKey),
  );

  return async (request, { afresh } = {}) => {
    if (listed.size === 0) return 'nobody';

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

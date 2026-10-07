import { randomBytes } from 'node:crypto';
import { type Sealing, sealingIn } from '../session/sealing';

export const aSessionKey = (): string => randomBytes(32).toString('base64');

export const aSealing = (key: string = aSessionKey()): Sealing => {
  const sealing = sealingIn({ REBASED_SESSION_KEY: key });

  if ('whyNot' in sealing) throw new Error(sealing.whyNot);
  return sealing;
};

export const sealedUnder = (key: string = aSessionKey()): (() => Sealing) => {
  const sealing = aSealing(key);

  return () => sealing;
};

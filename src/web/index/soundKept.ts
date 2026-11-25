import { attempt } from './finishedRun';

type Remembering = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const KEY = 'rebased:sound';

/** Sound is on until the reader turns it off, and stays off in this browser until they turn it back on. */
export const soundKept = (storage: () => Remembering = () => localStorage) => ({
  on: () => attempt(() => storage().getItem(KEY) !== 'off', true),
  keep: (on: boolean) => attempt(() => (on ? storage().removeItem(KEY) : storage().setItem(KEY, 'off')), undefined),
});

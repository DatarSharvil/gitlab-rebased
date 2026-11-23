import { usernameKey } from '~/shared/usernames';

type Remembering = Pick<Storage, 'getItem' | 'setItem'>;

// A browser that blocks storage, or Safari in a private window, throws on reaching it.
export const attempt = <T>(reach: () => T, otherwise: T): T => {
  try {
    return reach();
  } catch {
    return otherwise;
  }
};

export const finishedRun = (reader: string, year: string, storage: () => Remembering = () => localStorage) => {
  const key = `rebased:finished:${usernameKey(reader)}:${year}`;
  return {
    has: () => attempt(() => storage().getItem(key) === '1', false),
    mark: () => attempt(() => storage().setItem(key, '1'), undefined),
  };
};

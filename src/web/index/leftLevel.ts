import { usernameKey } from '~/shared/usernames';
import { attempt } from './finishedRun';

type Remembering = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const levelKept = (id: string, index: number, visitor: boolean): string | undefined =>
  visitor || index === 0 ? undefined : id;

export const leftLevel = (reader: string, year: string, storage: () => Remembering = () => sessionStorage) => {
  const key = `rebased:left:${usernameKey(reader)}:${year}`;
  return {
    at: () => attempt(() => storage().getItem(key) ?? undefined, undefined),
    keep: (id: string) => attempt(() => storage().setItem(key, id), undefined),
    forget: () => attempt(() => storage().removeItem(key), undefined),
  };
};

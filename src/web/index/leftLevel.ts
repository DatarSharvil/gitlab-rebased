import { usernameKey } from '~/shared/usernames';
import { kept, type Remembering } from './kept';

export const levelKept = (id: string, index: number, visitor: boolean): string | undefined =>
  visitor || index === 0 ? undefined : id;

export const leftLevel = (reader: string, year: string, storage: () => Remembering = () => sessionStorage) =>
  kept(`rebased:left:${usernameKey(reader)}:${year}`, storage);

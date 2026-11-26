import { usernameKey } from '~/shared/usernames';
import { kept, type Remembering } from './kept';

export const finishedRun = (reader: string, year: string, storage: () => Remembering = () => localStorage) => {
  const run = kept(`rebased:finished:${usernameKey(reader)}:${year}`, storage);
  return { has: () => run.get() === '1', mark: () => run.set('1') };
};

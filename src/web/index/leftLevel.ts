import { usernameKey } from '~/shared/usernames';
import { kept, type Remembering } from './kept';
import type { Route } from './runPlan';
import type { LevelId } from './storyLevels';

export interface Left {
  route: Route;
  id: string;
}

export const levelKept = (id: string, index: number, visitor: boolean): string | undefined =>
  visitor || index === 0 ? undefined : id;

const leftOf = (value: string | undefined): Left | undefined => {
  if (!value) return undefined;
  try {
    const { route, id } = JSON.parse(value) as Partial<Left>;
    return typeof route === 'string' && typeof id === 'string' ? { route, id } : undefined;
  } catch {
    return undefined;
  }
};

export const leftLevel = (reader: string, year: string, storage: () => Remembering = () => sessionStorage) => {
  const left = kept(`rebased:left:${usernameKey(reader)}:${year}`, storage);
  return {
    get: () => leftOf(left.get()),
    set: (route: Route, id: string) => left.set(JSON.stringify({ route, id } satisfies Left)),
    remove: left.remove,
  };
};

export const resumedAcross = (
  left: Left | undefined,
  routes: readonly { route: Route; shown: readonly LevelId[] }[],
): { on: number; at: number } | undefined => {
  const on = routes.findIndex(({ route }) => route === left?.route);
  const at = routes[on]?.shown.indexOf(left?.id as LevelId) ?? -1;
  return at < 0 ? undefined : { on, at };
};

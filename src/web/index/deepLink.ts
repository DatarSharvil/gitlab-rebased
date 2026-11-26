import type { LevelId } from './storyLevels';

export type DeepLink = 'card' | number;

export const FROM_LOADER = '#from-loader';

export const fromLoader = ({
  pathname,
  search,
  hash,
}: Pick<Location, 'pathname' | 'search' | 'hash'>): string | undefined =>
  hash === FROM_LOADER ? pathname + search : undefined;

export const deepLinkOf = (hash: string, shown: readonly LevelId[]): DeepLink | undefined => {
  if (!hash.startsWith('#')) return undefined;
  const id = hash.slice(1);
  if (id === 'card') return 'card';
  const index = shown.indexOf(id as LevelId);
  return index < 0 ? undefined : index;
};

export const deepLinkAcross = (
  hash: string,
  routes: readonly (readonly LevelId[])[],
): { on: number; to: DeepLink } | undefined => {
  for (const [on, shown] of routes.entries()) {
    const to = deepLinkOf(hash, shown);
    if (to !== undefined) return { on, to };
  }
  return undefined;
};

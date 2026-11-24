import type { ArchetypeKey } from '~/web/index/archetype';
import { RETURN_PATH } from '../authorising/authorisation';
import type { Tab } from '../authorising/browser';
import { LEADERBOARD_PATH } from '../serving/bugRunBoard';
import type { BoardAsked } from '../serving/store';

export interface ShownRow {
  readonly rank: number;
  readonly subjectId: string;
  readonly username: string;
  readonly score: number;
  readonly archetype: ArchetypeKey | null;
  readonly yours: boolean;
  readonly profile: string | undefined;
  readonly report: string | undefined;
}

export type ShownPlace =
  | { readonly kind: 'placed'; readonly rank: number; readonly score: number; readonly at: string }
  | { readonly kind: 'unplaced' };

export type Shown =
  | { readonly kind: 'loading' | 'failed' }
  | (BoardAsked & {
      readonly kind: 'board';
      readonly rows: readonly ShownRow[];
      readonly pages: number;
      readonly previous: string | undefined;
      readonly next: string | undefined;
      readonly place: ShownPlace | undefined;
    });

export type ShownBoard = Extract<Shown, { kind: 'board' }>;

export const placeOver = ({ rows, search, place }: ShownBoard): ShownPlace | undefined =>
  rows.length === 0 && search === '' ? undefined : place;

const MOST_PAGE = 1_000_000;

const LONGEST_USERNAME = 255;

const pageIn = (asked: string | null): number =>
  asked !== null && /^\d+$/.test(asked) ? Math.min(Math.max(Number(asked), 1), MOST_PAGE) : 1;

export const boardAsked = (query: URLSearchParams): BoardAsked => ({
  page: pageIn(query.get('page')),
  search: (query.get('q') ?? '').replaceAll('\0', '').trim().slice(0, LONGEST_USERNAME),
});

export const boardHref = ({ page, search }: BoardAsked): string => {
  const query = new URLSearchParams();

  if (page > 1) query.set('page', String(page));
  if (search !== '') query.set('q', search);
  return query.size === 0 ? LEADERBOARD_PATH : `${LEADERBOARD_PATH}?${query}`;
};

const CAME_FROM = 'rebased.board.cameFrom';

const PASSED_THROUGH = new Set([LEADERBOARD_PATH, RETURN_PATH]);

const pathHere = (address: string | null, origin: string): string | undefined => {
  const at = address === null ? null : URL.parse(address);

  return at?.origin === origin ? `${at.pathname}${at.search}` : undefined;
};

export const backFrom = (tab: Tab, referrer: string, origin: string): string => {
  const from = URL.parse(referrer);
  const cameFrom = from?.origin === origin && PASSED_THROUGH.has(from.pathname) ? tab.getItem(CAME_FROM) : referrer;
  const back = pathHere(cameFrom, origin);

  if (back === undefined) tab.removeItem(CAME_FROM);
  else tab.setItem(CAME_FROM, `${origin}${back}`);
  return back ?? '/';
};

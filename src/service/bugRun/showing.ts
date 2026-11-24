import { type Health, theStoreHealth } from '../logging/health';
import { reportAt } from '../serving/reports';
import type { BoardPage, BoardPlace, Store } from '../serving/store';
import { subjectIdOf } from '../serving/viewing';
import { type Signing, sessionOf } from '../session/signing';
import { boardAsked, boardHref, type Shown, type ShownPlace } from './reading';

export interface Showing extends Signing {
  readonly store: Pick<Store, 'boardPage' | 'boardPlaceOf'>;
  readonly storeHealth?: Health<unknown>;
}

export interface BoardShown {
  readonly shown: Shown;
  readonly signedIn: boolean | undefined;
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
}

const NO_STORE = { 'cache-control': 'no-store' };

interface Read {
  readonly read: BoardPage;
  readonly search: string;
  readonly yours: string | undefined;
  readonly instanceUrl: string | undefined;
  readonly place: ShownPlace | undefined;
}

const shownOf = ({ read: { rows, page, pages }, search, yours, instanceUrl, place }: Read): Shown => ({
  kind: 'board',
  rows: rows.map(({ rank, subjectId, username, score, archetype, report }) => ({
    rank,
    subjectId,
    username,
    score,
    archetype,
    yours: subjectId === yours,
    profile: instanceUrl === undefined ? undefined : `${instanceUrl}/${encodeURIComponent(username)}`,
    report: report === null ? undefined : reportAt(report),
  })),
  page,
  pages,
  search,
  previous: page > 1 ? boardHref({ page: page - 1, search }) : undefined,
  next: page < pages ? boardHref({ page: page + 1, search }) : undefined,
  place,
});

const shownPlace = (place: BoardPlace | undefined): ShownPlace =>
  place === undefined
    ? { kind: 'unplaced' }
    : { kind: 'placed', rank: place.rank, score: place.score, at: boardHref({ page: place.page, search: '' }) };

const placeOf = async (
  { rows }: BoardPage,
  yours: string | undefined,
  store: Showing['store'],
): Promise<ShownPlace | undefined> =>
  yours === undefined || rows.some(({ subjectId }) => subjectId === yours)
    ? undefined
    : shownPlace(await store.boardPlaceOf(yours));

export const showTheBoard = async (request: Request, deps: Showing): Promise<BoardShown> => {
  const { page, search } = boardAsked(new URL(request.url).searchParams);

  try {
    const session = deps.application === undefined ? 'unanswered' : await sessionOf(request, deps);
    const yours = typeof session === 'object' ? subjectIdOf(session.looking.viewer.id) : undefined;
    const read = await deps.store.boardPage({ page, search });
    const place = await placeOf(read, yours, deps.store);

    return {
      shown: shownOf({ read, search, yours, instanceUrl: deps.application?.instanceUrl, place }),
      signedIn: session === 'unanswered' ? undefined : session !== undefined,
      status: 200,
      headers: NO_STORE,
    };
  } catch (cause) {
    (deps.storeHealth ?? theStoreHealth).failed(cause);
    return { shown: { kind: 'failed' }, signedIn: undefined, status: 503, headers: NO_STORE };
  }
};

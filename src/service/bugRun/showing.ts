import { type Health, theStoreHealth } from '../logging/health';
import type { BoardPage, Store } from '../serving/store';
import { subjectIdOf } from '../serving/viewing';
import { type Signing, sessionOf } from '../session/signing';
import { boardAsked, boardHref, type Shown } from './reading';

export interface Showing extends Signing {
  readonly store: Pick<Store, 'boardPage'>;
  readonly storeHealth?: Health<unknown>;
}

export interface BoardShown {
  readonly shown: Shown;
  readonly signedIn: boolean | undefined;
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
}

const NO_STORE = { 'cache-control': 'no-store' };

const shownOf = ({ rows, page, pages }: BoardPage, search: string, yours: string | undefined): Shown => ({
  kind: 'board',
  rows: rows.map(({ rank, subjectId, username, score, archetype }) => ({
    rank,
    subjectId,
    username,
    score,
    archetype,
    yours: subjectId === yours,
  })),
  page,
  pages,
  search,
  previous: page > 1 ? boardHref({ page: page - 1, search }) : undefined,
  next: page < pages ? boardHref({ page: page + 1, search }) : undefined,
});

export const showTheBoard = async (request: Request, deps: Showing): Promise<BoardShown> => {
  const { page, search } = boardAsked(new URL(request.url).searchParams);

  try {
    const session = deps.application === undefined ? 'unanswered' : await sessionOf(request, deps);
    const yours = typeof session === 'object' ? subjectIdOf(session.looking.viewer.id) : undefined;
    const read = await deps.store.boardPage({ page, search });

    return {
      shown: shownOf(read, search, yours),
      signedIn: session === 'unanswered' ? undefined : session !== undefined,
      status: 200,
      headers: NO_STORE,
    };
  } catch (cause) {
    (deps.storeHealth ?? theStoreHealth).failed(cause);
    return { shown: { kind: 'failed' }, signedIn: undefined, status: 503, headers: NO_STORE };
  }
};

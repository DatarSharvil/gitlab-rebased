import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { usernameKey } from '~/shared/usernames';
import { heldAt, seasonOf } from '../serving/holding';
import type { Store } from '../serving/store';
import { A_ROSTER, refused, refusedUnread } from '../writing/admitting';

const STATS_TOKEN = 'REBASED_STATS_TOKEN';

const SHORTEST_TOKEN = 24;

const LEAST_VISITS = [1, 10, 100];

const NOT_KEPT = { 'cache-control': 'no-store' };

const rosterSchema = z.object({ team: z.array(z.string()).default([]), forks: z.array(z.string()).default([]) });

type Tally = Record<string, number>;

interface Counts {
  readonly visits: Tally;
  readonly unfurls: Tally;
  readonly cardFetches: Tally;
  bots: number;
  ownVisits: number;
}

interface Held {
  readonly totals: Counts;
  readonly days: Record<string, Counts>;
  readonly pages: Tally;
}

export interface Tallying {
  readonly token: string | undefined;
  readonly store: Pick<Store, 'counted' | 'season' | 'publishers'>;
  readonly now?: number;
}

export const statsToken = (env: Record<string, string | undefined> = process.env): string | undefined => {
  const given = env[STATS_TOKEN]?.trim();

  if (!given) return undefined;
  if (given.length < SHORTEST_TOKEN) throw new Error(`${STATS_TOKEN} is under ${SHORTEST_TOKEN} characters`);
  return given;
};

const digestOf = (text: string): Buffer => createHash('sha256').update(text).digest();

const noCounts = (): Counts => ({ visits: {}, unfurls: {}, cardFetches: {}, bots: 0, ownVisits: 0 });

const add = (tally: Tally, key: string, count: number): void => {
  tally[key] = (tally[key] ?? 0) + count;
};

const tallied = async (store: Tallying['store'], roster: z.infer<typeof rosterSchema>, now: number) => {
  const { visits, daily } = await store.counted();
  const seasons = new Map<number, Held>();
  const seasonAt = (at: number): Held => {
    const season = seasons.get(seasonOf(at)) ?? { totals: noCounts(), days: {}, pages: {} };

    seasons.set(seasonOf(at), season);
    return season;
  };
  const on = (day: string): Counts[] => {
    const { totals, days } = seasonAt(Date.parse(day));

    days[day] ??= noCounts();
    return [totals, days[day]];
  };

  seasonAt(now);
  for (const { subjectId, year, day, source, count } of visits) {
    add(seasonAt(Date.parse(day)).pages, heldAt({ subjectId, year }), count);
    for (const each of on(day)) add(each.visits, source, count);
  }
  for (const { day, measure, class: platform, count } of daily) {
    for (const each of on(day)) {
      if (measure === 'bot') each.bots += count;
      else if (measure === 'own_visit') each.ownVisits += count;
      else add(measure === 'unfurl' ? each.unfurls : each.cardFetches, platform, count);
    }
  }

  const answered = [...seasons].map(async ([season, { totals, days, pages }]) => {
    const { signedIn, started, published, takenDown } = await store.season(season);
    const publishers = new Set(await store.publishers(season));
    const among = (usernames: string[]) =>
      new Set(usernames.map(usernameKey).filter((one) => publishers.has(one))).size;
    const team = among(roster.team);
    const visited = Object.values(pages);

    return [
      season,
      {
        signedIn,
        started,
        published,
        publishRate: signedIn === 0 ? null : published / signedIn,
        team,
        community: publishers.size - team,
        onBothPaths: among(roster.forks),
        takenDown,
        pagesVisited: Object.fromEntries(
          LEAST_VISITS.map((least) => [`${least}+`, visited.filter((n) => n >= least).length]),
        ),
        mostViews: Math.max(0, ...visited),
        ...totals,
        days,
      },
    ];
  });

  return Object.fromEntries(await Promise.all(answered));
};

export const statsFor = async (request: Request, { token, store, now = Date.now() }: Tallying): Promise<Response> => {
  if (token === undefined) return new Response(null, { status: 404 });

  const presented = digestOf(request.headers.get('authorization') ?? '');

  if (!timingSafeEqual(presented, digestOf(`Bearer ${token}`))) return refused(401, 'Send the stats token as Bearer.');

  const unread = refusedUnread(request, A_ROSTER);

  if (unread !== undefined) return unread;

  const roster = rosterSchema.safeParse(await request.json().catch(() => undefined));

  if (!roster.success) return refused(400, 'Send {"team": [<username>], "forks": [<username>]}, either optional.');

  return Response.json({ seasons: await tallied(store, roster.data, now) }, { headers: NOT_KEPT });
};

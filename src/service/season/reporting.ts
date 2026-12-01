import { usernameKey } from '~/shared/usernames';
import { isPerson } from '~/web/figures/people';
import { seasonOf } from '../serving/holding';
import { TEAM_YML, teamIn } from './team';

const CANONICAL = 85606680;

const THE_ISSUE = 'projects/gitlab-org%2Fdeveloper-relations%2Fcontributor-success%2Fteam-task/issues/1051';

/** GA4 has a day's data in 24 to 48 hours. */
const TWO_DAYS = 2 * 24 * 60 * 60 * 1000;

const A_PAGE = 100;

const SITE_WITHIN = 30_000;

const TOP = 10;

/** Anybody sets a campaign's name, so none reaches the note as Markdown, a mention or a quick action. */
const NOT_PLAIN = /[^\w .()+-]/g;

const JSON_BODY = { 'content-type': 'application/json' };

/** How the job finds its own last post among 1051's comments. */
const MARK = '<!-- rebased-season-report -->';

const DAY = 24 * 60 * 60 * 1000;

const NOT_SHARED = new Set(['internal', 'none', 'search', 'other']);

const MOMENTS = ['share', 'story_complete', 'select_content', 'story_start', 'create_own', 'contribute_open'];

const PARAMETERS = ['method', 'from', 'placement', 'content_type'];

const SPLIT_BY: Record<string, string> = {
  share: 'method',
  story_start: 'from',
  create_own: 'placement',
  contribute_open: 'content_type',
};

const SHARES = ['linkedin', 'x', 'native', 'link', 'copy', 'download'].map((method) => `share ${method}`);

type Row = (string | number)[];

interface Fork {
  readonly id: number;
  readonly path_with_namespace: string;
  readonly visibility: string;
  readonly pages_access_level: string;
  readonly forks_count: number;
  readonly namespace: { readonly kind: string; readonly path: string };
}

type Tally = Record<string, number>;

interface Counts {
  readonly visits: Tally;
  readonly unfurls: Tally;
  readonly cardFetches: Tally;
}

interface Season extends Counts {
  readonly signedIn: number;
  readonly started: number;
  readonly published: number;
  readonly team: number;
  readonly community: number;
  readonly onBothPaths: number;
  readonly takenDown: number;
  readonly pagesVisited: Tally;
  readonly mostViews: number;
  readonly days: Record<string, Counts>;
}

interface Ga4 {
  readonly sessions: Row[];
  readonly season: Tally;
  readonly week: Tally;
}

interface Snapshot {
  readonly published?: number;
  readonly service?: Partial<Season>;
}

export interface Reporting {
  readonly send: typeof fetch;
  readonly gitlab: { readonly api: string; readonly token: string };
  readonly service: { readonly url: string; readonly token: string };
  readonly ga4?: { readonly property: string; readonly token: () => Promise<string>; readonly quotaProject?: string };
  readonly job?: { readonly url: string; readonly sha: string };
  readonly now?: number;
}

interface Federation {
  readonly provider: string;
  readonly serviceAccount: string;
  readonly idToken: string;
}

interface Ga4Report {
  readonly rows?: { readonly dimensionValues: { value: string }[]; readonly metricValues: { value: string }[] }[];
}

const ok = async (what: string, answer: Promise<Response>): Promise<Response> => {
  const read = await answer;

  if (!read.ok) throw new Error(`${what} answered ${read.status}`);
  return read;
};

const answered = async <T>(what: string, answer: Promise<Response>): Promise<T> =>
  (await (await ok(what, answer)).json()) as T;

const forksOf = async (id: number, reporting: Reporting): Promise<Fork[]> => {
  const { send, gitlab } = reporting;
  const forks: Fork[] = [];

  for (let page = 1; forks.length === (page - 1) * A_PAGE; page++) {
    const url = `${gitlab.api}/projects/${id}/forks?per_page=${A_PAGE}&page=${page}`;

    forks.push(...(await answered<Fork[]>('The forks API', send(url, { headers: { 'private-token': gitlab.token } }))));
  }
  const deeper = await Promise.all(
    forks.filter((fork) => fork.forks_count > 0).map((fork) => forksOf(fork.id, reporting)),
  );

  return [...forks, ...deeper.flat()];
};

/** A fork's site counts when its page is of the fork's own owner, for this season. */
const siteOwner = async (fork: Fork, season: number, send: typeof fetch): Promise<string | undefined> => {
  const [top, ...rest] = fork.path_with_namespace.split('/');
  const answer = await send(`https://${top}.gitlab.io/${rest.join('/')}/`, {
    signal: AbortSignal.timeout(SITE_WITHIN),
  }).catch(() => undefined);

  if (answer?.status !== 200) return undefined;
  const owner = new RegExp(`<title>GitLab Rebased ${season} - @([^<\\s]+)</title>`).exec(await answer.text())?.[1];

  return owner !== undefined &&
    fork.namespace.kind === 'user' &&
    usernameKey(owner) === usernameKey(fork.namespace.path)
    ? usernameKey(owner)
    : undefined;
};

const forkSites = async (season: number, reporting: Reporting): Promise<string[]> => {
  const published = (await forksOf(CANONICAL, reporting)).filter(
    (fork) => fork.visibility === 'public' && ['enabled', 'public'].includes(fork.pages_access_level),
  );
  const owners = await Promise.all(published.map((fork) => siteOwner(fork, season, reporting.send)));

  return [...new Set(owners.filter((owner) => owner !== undefined))];
};

const ga4Of = async (season: number, { send, ga4, service }: Reporting): Promise<Ga4 | undefined> => {
  if (ga4 === undefined) return undefined;
  const seasonRange = { startDate: `${season}-02-01`, endDate: '2daysAgo' };
  const host = { filter: { fieldName: 'hostName', stringFilter: { value: new URL(service.url).hostname } } };
  const moments = { filter: { fieldName: 'eventName', inListFilter: { values: MOMENTS } } };
  const { reports } = await answered<{ reports: Ga4Report[] }>(
    'GA4',
    send(`https://analyticsdata.googleapis.com/v1beta/properties/${ga4.property}:batchRunReports`, {
      method: 'POST',
      headers: {
        ...JSON_BODY,
        authorization: `Bearer ${await ga4.token()}`,
        ...(ga4.quotaProject && { 'x-goog-user-project': ga4.quotaProject }),
      },
      body: JSON.stringify({
        requests: [
          {
            dateRanges: [seasonRange],
            dimensions: [{ name: 'sessionSource' }, { name: 'sessionMedium' }, { name: 'sessionCampaignName' }],
            metrics: [{ name: 'sessions' }],
            dimensionFilter: host,
            orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
            limit: TOP,
          },
          {
            dateRanges: [seasonRange, { startDate: '8daysAgo', endDate: '2daysAgo' }],
            dimensions: [
              { name: 'eventName' },
              ...PARAMETERS.map((parameter) => ({ name: `customEvent:${parameter}` })),
            ],
            metrics: [{ name: 'eventCount' }],
            dimensionFilter: { andGroup: { expressions: [host, moments] } },
          },
        ],
      }),
    }),
  );
  const [sessions, events] = reports.map(({ rows = [] }) =>
    rows.map((row) => [
      ...row.dimensionValues.map(({ value }) => value.replace(NOT_PLAIN, '')),
      Number(row.metricValues[0].value),
    ]),
  );
  const told: Ga4 = { sessions, season: {}, week: {} };

  // GA4 adds a `dateRange` dimension, last, to a report over more than one range.
  for (const row of events) {
    const [name, ...values] = row.slice(0, -2).map(String);
    const [range, count] = [String(row.at(-2)), Number(row.at(-1))];
    const tally = range === 'date_range_1' ? told.week : told.season;
    const by = SPLIT_BY[name];

    add(tally, name, count);
    if (by !== undefined) add(tally, `${name} ${values[PARAMETERS.indexOf(by)]}`, count);
  }
  return told;
};

export const federatedToken = async (send: typeof fetch, { provider, serviceAccount, idToken }: Federation) => {
  const exchanged = await answered<{ access_token: string }>(
    'Google STS',
    send('https://sts.googleapis.com/v1/token', {
      method: 'POST',
      headers: JSON_BODY,
      body: JSON.stringify({
        grantType: 'urn:ietf:params:oauth:grant-type:token-exchange',
        audience: `//iam.googleapis.com/${provider}`,
        scope: 'https://www.googleapis.com/auth/cloud-platform',
        requestedTokenType: 'urn:ietf:params:oauth:token-type:access_token',
        subjectTokenType: 'urn:ietf:params:oauth:token-type:jwt',
        subjectToken: idToken,
      }),
    }),
  );
  const impersonated = await answered<{ accessToken: string }>(
    'Google IAM',
    send(`https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${serviceAccount}:generateAccessToken`, {
      method: 'POST',
      headers: { ...JSON_BODY, authorization: `Bearer ${exchanged.access_token}` },
      body: JSON.stringify({ scope: ['https://www.googleapis.com/auth/analytics.readonly'] }),
    }),
  );

  return impersonated.accessToken;
};

const add = (tally: Tally, key: string, count: number): void => {
  tally[key] = (tally[key] ?? 0) + count;
};

const sum = (tally: Tally = {}): number => Object.values(tally).reduce((all, count) => all + count, 0);

const listed = (tally: Tally): string =>
  Object.entries(tally)
    .sort(([, one], [, other]) => other - one)
    .map(([name, count]) => `${name} ${count}`)
    .join(', ');

const table = (head: string[], rows: Row[], left: number[] = [0]): string =>
  [head, head.map((_, at) => (left.includes(at) ? ':--' : '--:')), ...rows]
    .map((row) => `| ${row.join(' | ')} |`)
    .join('\n');

const signed = (now: number, was: unknown): string => {
  if (typeof was !== 'number') return '–';
  const by = now - was;

  return by > 0 ? `+${by}` : by < 0 ? `−${-by}` : '0';
};

const shareOf = (part: number, whole: number): string => (whole === 0 ? '–' : `${Math.round((part / whole) * 100)}%`);

const dayOf = (at: number, timeZone = 'UTC'): string =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone }).format(at);

const isCommunity = (username: string, team: Set<string>): boolean =>
  !team.has(username) && !username.endsWith('-ext') && isPerson(username);

const lastPost = async ({ send, gitlab }: Reporting): Promise<{ at: number; snapshot: Snapshot } | undefined> => {
  const headers = { 'private-token': gitlab.token };
  const [poster, notes] = await Promise.all([
    answered<{ id: number }>('The user API', send(`${gitlab.api}/user`, { headers })),
    answered<{ id: number; body: string; author: { id: number } }[]>(
      'The notes API',
      send(`${gitlab.api}/${THE_ISSUE}/notes?sort=desc&order_by=created_at&per_page=${A_PAGE}`, { headers }),
    ),
  ]);
  const last = notes.find(({ body, author }) => author.id === poster.id && body.startsWith(MARK));
  const json = last && /```json\n(.*)\n```/.exec(last.body)?.[1];

  if (last === undefined || json === undefined) return undefined;
  try {
    const snapshot: unknown = JSON.parse(json);

    return typeof snapshot === 'object' && snapshot !== null
      ? { at: last.id, snapshot: snapshot as Snapshot }
      : undefined;
  } catch {
    return undefined;
  }
};

export const reportSeason = async (reporting: Reporting): Promise<string> => {
  const { send, service, gitlab, ga4: reading, job, now = Date.now() } = reporting;
  const season = seasonOf(now - TWO_DAYS);
  const [yml, forks, ga4, last] = await Promise.all([
    ok('team.yml', send(TEAM_YML)).then((answer) => answer.text()),
    forkSites(season, reporting),
    ga4Of(season, reporting),
    lastPost(reporting),
  ]);
  const team = new Set(
    teamIn(yml)
      .filter(({ coreTeam }) => !coreTeam)
      .map(({ username }) => usernameKey(username)),
  );
  const { seasons } = await answered<{ seasons: Record<string, Season> }>(
    'The service',
    send(new URL('/stats', service.url), {
      method: 'POST',
      headers: { ...JSON_BODY, authorization: `Bearer ${service.token}` },
      body: JSON.stringify({ team: [...team], forks }),
    }),
  );
  const ours = seasons[season];
  const was = last?.snapshot.service ?? {};
  const web = gitlab.api.replace(/\/api\/v4$/, '');
  const issue = `${web}/gitlab-org/developer-relations/contributor-success/team-task/-/issues/1051`;
  const project = `${web}/gitlab-org/gitlab-rebased`;
  const forkTeam = forks.filter((owner) => team.has(owner)).length;
  const community = forks.filter((owner) => isCommunity(owner, team)).length;
  const published = ours.published + forks.length - ours.onBothPaths;
  const day = new Date(now).toISOString().slice(0, 10);
  const snapshot = { day, season, published, service: ours, forks: { sites: forks.length, team: forkTeam, community }, ga4 }; // biome-ignore format: one snapshot a line
  const week = Object.entries(ours.days)
    .filter(([on]) => on > new Date(now - 7 * DAY).toISOString().slice(0, 10))
    .map(([, counts]) => counts);
  const inWeek = (pick: (counts: Counts) => Tally) => week.reduce((all, counts) => all + sum(pick(counts)), 0);
  const shared = (visits: Tally): Tally =>
    Object.fromEntries(Object.entries(visits).filter(([source]) => !NOT_SHARED.has(source)));
  const told = (key: string, at: 'season' | 'week') => (ga4 === undefined ? '–' : (ga4[at][key] ?? 0));
  const both = (one: string, other: string, at: 'season' | 'week') => `${told(one, at)} / ${told(other, at)}`;
  const each = (keys: readonly string[], at: 'season' | 'week') => keys.map((key) => told(key, at)).join(' / ');
  const splits = (name: string, values: readonly string[]) => {
    const keys = values.map((value) => `${name} ${value}`);

    return (['season', 'week'] as const).map((at) =>
      ga4 === undefined ? '–' : `${told(name, at)} (${each(keys, at)})`,
    );
  };
  const previews = (tally: Tally) => (sum(tally) === 0 ? 'none yet' : `${sum(tally)} (${listed(tally)})`);
  const ga4Day = dayOf(now - TWO_DAYS, 'America/Los_Angeles');
  const sources = Object.keys(ours.visits).length;
  const monday = now - ((new Date(now).getUTCDay() + 6) % 7) * DAY;

  return [
    MARK,
    `## GitLab Rebased ${season} · week of ${dayOf(monday)}`,
    `**Total of published pages: ${published}**${last === undefined ? '' : ` (${signed(published, last.snapshot.published)} since [last week](${issue}#note_${last.at}))`}`, // biome-ignore format: one line a line
    '### Who published',
    table(
      ['', 'Service', 'Forks', 'Both', 'One per person', 'Δ week'],
      [
        ['Everyone', ours.published, forks.length, ours.onBothPaths, `**${published}**`, signed(published, last?.snapshot.published)], // biome-ignore format: one row a line
        ['Team', ours.team, forkTeam, '', '', ''],
        ['Community', ours.community, community, '', '', ''],
      ],
    ),
    '### From signing in to a live page',
    table(
      ['Step', 'People', 'Of signed in', 'Dropped here', 'Δ week'],
      [
        ['Signed in', ours.signedIn, shareOf(ours.signedIn, ours.signedIn), '', signed(ours.signedIn, was.signedIn)],
        ['Started a gather', ours.started, shareOf(ours.started, ours.signedIn), `${Math.max(0, ours.signedIn - ours.started)} never started`, signed(ours.started, was.started)], // biome-ignore format: one row a line
        ['Page live', ours.published, `**${shareOf(ours.published, ours.signedIn)}**`, `${Math.max(0, ours.started - ours.published)} failed or still running`, signed(ours.published, was.published)], // biome-ignore format: one row a line
        ['Took a year down', ours.takenDown, '', '', signed(ours.takenDown, was.takenDown)],
      ],
      [0, 3],
    ),
    '### Reach',
    table(
      ['Measure', 'Season', 'Last 7 days'],
      [
        ['Page views by others', sum(ours.visits), inWeek(({ visits }) => visits)],
        ['Published pages seen by someone else', `${ours.pagesVisited['1+']} of ${ours.published}`, ''],
        ['… seen 10+ / 100+ times', `${ours.pagesVisited['10+']} / ${ours.pagesVisited['100+']}`, ''],
        ['Most views on one page', ours.mostViews, ''],
      ],
    ),
    sources === 0
      ? 'No views by others yet.'
      : sources < 3
        ? `Views came from: ${listed(ours.visits)}`
        : table(
            ['Source', 'Views'],
            Object.entries(ours.visits).sort(([, one], [, other]) => other - one),
          ),
    '### Sharing',
    table(
      ['Measure', 'Season', 'Last 7 days', 'Source'],
      [
        ['Share clicks: LinkedIn / X / native / link / copy / download', each(SHARES, 'season'), each(SHARES, 'week'), 'GA4, consenting visitors only'], // biome-ignore format: one row a line
        ['Link previews (Slack, LinkedIn, …)', previews(ours.unfurls), inWeek(({ unfurls }) => unfurls), 'Store, everyone'], // biome-ignore format: one row a line
        ['Card image fetched by a platform', previews(ours.cardFetches), inWeek(({ cardFetches }) => cardFetches), 'Store, everyone'], // biome-ignore format: one row a line
        ['Views from social sites and shared links', sum(shared(ours.visits)), inWeek(({ visits }) => shared(visits)), 'Store, everyone'], // biome-ignore format: one row a line
        ['Story finished / dashboard opened from the card', both('story_complete', 'select_content', 'season'), both('story_complete', 'select_content', 'week'), 'GA4, consenting visitors only'], // biome-ignore format: one row a line
      ],
      [0, 3],
    ),
    '### On a page',
    table(
      ['Measure', 'Season', 'Last 7 days', 'Source'],
      [
        ['Stories started (play / card / level)', ...splits('story_start', ['play', 'card', 'level']), 'GA4, consenting visitors only'], // biome-ignore format: one row a line
        ['"Play your own" clicked (start / level / end)', ...splits('create_own', ['start', 'level', 'end']), 'GA4, consenting visitors only'], // biome-ignore format: one row a line
        ['Contributor links followed (join / level up)', ...splits('contribute_open', ['join', 'level_up']), 'GA4, consenting visitors only'], // biome-ignore format: one row a line
      ],
      [0, 3],
    ),
    `<details><summary>GA4 sessions by source, medium and campaign</summary>\n\n${
      ga4 === undefined
        ? 'GA4 was not read.'
        : ga4.sessions.length === 0
          ? `No sessions up to ${ga4Day}.`
          : table(['Source', 'Medium', 'Campaign', 'Sessions'], ga4.sessions, [0, 1, 2])
    }\n\n</details>`,
    '### Where each number comes from',
    table(
      ['Number', 'Source', 'Check it'],
      [
        ['People, pages, views, previews', "The service's store, `POST /stats`", `[Definitions](${project}/-/blob/main/doc/Service.md#the-seasons-numbers)`], // biome-ignore format: one row a line
        ['Fork sites', "Public forks whose Pages site carries their owner's page for the season", `[Forks](${project}/-/forks)`], // biome-ignore format: one row a line
        ['Team', '`gitlab:` handles in `team.yml`, Core Team not counted', `[team.yml](${TEAM_YML})`],
        ['GA4', reading === undefined ? 'Not read' : `Property ${reading.property}, \`${new URL(service.url).hostname}\` only, up to two days ago`, reading === undefined ? '' : `[GA4](https://analytics.google.com/analytics/web/#/p${reading.property}/reports/intelligenthome) (needs access)`], // biome-ignore format: one row a line
        ['This post', job === undefined ? 'A run by hand' : `Scheduled job at [\`${job.sha.slice(0, 8)}\`](${project}/-/commit/${job.sha})`, job === undefined ? '' : `[Job log](${job.url})`], // biome-ignore format: one row a line
      ],
      [0, 1, 2],
    ),
    `<sub>Service and forks as of ${dayOf(now)} ${new Date(now).toISOString().slice(11, 16)} UTC · GA4 up to ${ga4Day}, Pacific time</sub>`, // biome-ignore format: one line a line
    `<details><summary>Snapshot</summary>\n\n\`\`\`json\n${JSON.stringify(snapshot)}\n\`\`\`\n\n</details>`,
  ].join('\n\n');
};

export const postNote = async (body: string, { send, gitlab }: Reporting): Promise<void> => {
  await ok(
    'The notes API',
    send(`${gitlab.api}/${THE_ISSUE}/notes`, {
      method: 'POST',
      headers: { ...JSON_BODY, 'private-token': gitlab.token },
      body: JSON.stringify({ body }),
    }),
  );
};

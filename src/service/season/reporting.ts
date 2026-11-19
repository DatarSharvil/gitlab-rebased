import { usernameKey } from '~/shared/usernames';
import { isPerson } from '~/web/figures/people';
import { seasonOf } from '../serving/holding';

const CANONICAL = 85606680;

const TEAM_YML = 'https://about.gitlab.com/company/team/team.yml';

const THE_ISSUE = 'projects/gitlab-org%2Fdeveloper-relations%2Fcontributor-success%2Fteam-task/issues/1051';

/** GA4 has a day's data in 24 to 48 hours. */
const TWO_DAYS = 2 * 24 * 60 * 60 * 1000;

const A_PAGE = 100;

const SITE_WITHIN = 30_000;

const TOP = 10;

/** Anybody sets a campaign's name, so none reaches the note as Markdown, a mention or a quick action. */
const NOT_PLAIN = /[^\w .()+-]/g;

const JSON_BODY = { 'content-type': 'application/json' };

type Row = (string | number)[];

interface Fork {
  readonly id: number;
  readonly path_with_namespace: string;
  readonly visibility: string;
  readonly pages_access_level: string;
  readonly forks_count: number;
  readonly namespace: { readonly kind: string; readonly path: string };
}

interface Season {
  readonly signedIn: number;
  readonly started: number;
  readonly published: number;
  readonly publishRate: number | null;
  readonly team: number;
  readonly community: number;
  readonly onBothPaths: number;
  readonly takenDown: number;
  readonly visits: Record<string, number>;
  readonly unfurls: Record<string, number>;
}

export interface Reporting {
  readonly send: typeof fetch;
  readonly gitlab: { readonly api: string; readonly token: string };
  readonly service: { readonly url: string; readonly token: string };
  readonly ga4?: { readonly property: string; readonly token: () => Promise<string>; readonly quotaProject?: string };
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

const teamIn = (yml: string): string[] =>
  yml
    .split(/^- /m)
    .filter((entry) => !/^ {2}- Core Team$/m.test(entry))
    .flatMap((entry) => /^ {0,2}gitlab: *(\S+)/m.exec(entry)?.[1] ?? []);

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

const ga4Of = async (season: number, { send, ga4, service }: Reporting): Promise<Row[][] | undefined> => {
  if (ga4 === undefined) return undefined;
  const dateRanges = [{ startDate: `${season}-02-01`, endDate: '2daysAgo' }];
  const report = (dimensions: string[], metric: string) => ({
    dateRanges,
    dimensions: dimensions.map((name) => ({ name })),
    metrics: [{ name: metric }],
    dimensionFilter: { filter: { fieldName: 'hostName', stringFilter: { value: new URL(service.url).hostname } } },
    orderBys: [{ metric: { metricName: metric }, desc: true }],
    limit: TOP,
  });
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
          report(['sessionSource', 'sessionMedium', 'sessionCampaignName'], 'sessions'),
          report(['country', 'deviceCategory'], 'sessions'),
          report(['eventName'], 'eventCount'),
        ],
      }),
    }),
  );

  return reports.map(({ rows = [] }) =>
    rows.map((row) => [
      ...row.dimensionValues.map(({ value }) => value.replace(NOT_PLAIN, '')),
      Number(row.metricValues[0].value),
    ]),
  );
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

const table = (head: string[], rows: Row[]): string =>
  [head, head.map((_, at) => (at === 0 ? '---' : '---:')), ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');

const tally = (counts: Record<string, number>): Row[] =>
  Object.entries(counts)
    .sort(([, one], [, other]) => other - one)
    .slice(0, TOP);

const isCommunity = (username: string, team: Set<string>): boolean =>
  !team.has(username) && !username.endsWith('-ext') && isPerson(username);

export const reportSeason = async (reporting: Reporting): Promise<string> => {
  const { send, service, now = Date.now() } = reporting;
  const season = seasonOf(now - TWO_DAYS);
  const [yml, forks, ga4] = await Promise.all([
    ok('team.yml', send(TEAM_YML)).then((answer) => answer.text()),
    forkSites(season, reporting),
    ga4Of(season, reporting),
  ]);
  const team = new Set(teamIn(yml).map(usernameKey));
  const { seasons } = await answered<{ seasons: Record<string, Season> }>(
    'The service',
    send(new URL('/stats', service.url), {
      method: 'POST',
      headers: { ...JSON_BODY, authorization: `Bearer ${service.token}` },
      body: JSON.stringify({ team: [...team], forks }),
    }),
  );
  const ours = seasons[season];
  const forkTeam = forks.filter((owner) => team.has(owner)).length;
  const rate = ours.publishRate === null ? '–' : `${Math.round(ours.publishRate * 100)}%`;
  const community = forks.filter((owner) => isCommunity(owner, team)).length;
  const day = new Date(now).toISOString().slice(0, 10);
  const snapshot = { day, season, service: ours, forks: { sites: forks.length, team: forkTeam, community }, ga4 };

  return [
    `### GitLab Rebased ${season}, ${day}`,
    table(
      ['Published pages', 'Service', 'Forks', 'Both', 'One per person'],
      [
        ['Everyone', ours.published, forks.length, ours.onBothPaths, ours.published + forks.length - ours.onBothPaths],
        ['Team', ours.team, forkTeam, '', ''],
        ['Community', ours.community, community, '', ''],
      ],
    ),
    table(
      ['On the service', ''],
      [
        ['Signed in', ours.signedIn],
        ['Started', ours.started],
        ['Published', ours.published],
        ['Publish rate', rate],
        ['Taken down', ours.takenDown],
      ],
    ),
    table(['Visits by others', ''], tally(ours.visits)),
    table(['Unfurls', ''], tally(ours.unfurls)),
    ga4 === undefined
      ? 'GA4 was not read.'
      : table(['GA4 source', 'Medium', 'Campaign', 'Sessions to two days ago'], ga4[0]),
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

import { describe, expect, it } from 'vitest';
import { federatedToken, postNote, type Reporting, reportSeason } from './reporting';

const API = 'https://gitlab.example.com/api/v4';

const NOW = Date.parse('2026-12-09T08:00:00.000Z');

const TEAM_YML = `---
- slug: bob
  type: person
  gitlab: Bob
  departments:
  - Engineering
- slug: carol
  type: person
  gitlab: carol
  departments:
  - Core Team
`;

const fork = (id: number, path: string, over: object = {}) => ({
  id,
  path_with_namespace: path,
  visibility: 'public',
  pages_access_level: 'enabled',
  forks_count: 0,
  namespace: { kind: 'user', path: path.split('/')[0] },
  ...over,
});

const ga4Row = (dimensions: string[], count: number) => ({
  dimensionValues: dimensions.map((value) => ({ value })),
  metricValues: [{ value: String(count) }],
});

const moment = (name: string, parameters: Record<string, string>, count: number, range = 'date_range_0') =>
  ga4Row([name, ...['method', 'from', 'placement', 'content_type'].map((key) => parameters[key] ?? '(not set)'), range], count); // biome-ignore format: one row a line

const site =
  (owner: string, year = 2026) =>
  () =>
    new Response(`<title>GitLab Rebased ${year} - @${owner}</title>`);

const sending = (routes: Record<string, (init?: RequestInit) => Response>) => {
  const sent: { url: string; init?: RequestInit }[] = [];
  const send = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const route = Object.keys(routes).find((prefix) => url.startsWith(prefix));

    sent.push({ url, init });
    return route === undefined ? new Response(null, { status: 404 }) : routes[route](init);
  }) as typeof fetch;

  return { send, sent };
};

describe('the season, reported on 1051', () => {
  it('counts each fork site of its owner this season, splits both paths by team, counts no bot or -ext owner as community, compares with its own last post, and names nobody', async () => {
    const SEASON = {
      signedIn: 8,
      started: 6,
      published: 4,
      team: 1,
      community: 3,
      onBothPaths: 1,
      takenDown: 0,
      pagesVisited: { '1+': 3, '10+': 0, '100+': 0 },
      mostViews: 7,
      visits: { linkedin: 7, none: 2 },
      unfurls: { slack: 3 },
      cardFetches: {},
      days: {
        '2026-11-01': { visits: { none: 2 }, unfurls: { slack: 3 }, cardFetches: {} },
        '2026-12-08': { visits: { linkedin: 7 }, unfurls: {}, cardFetches: {} },
      },
    };
    const LAST_POST = `<!-- rebased-season-report -->\n\n\`\`\`json\n${JSON.stringify({ published: 1, service: { signedIn: 2, started: 1, published: 1, takenDown: 0 } })}\n\`\`\``; // biome-ignore format: one post a line
    const { send, sent } = sending({
      'https://about.gitlab.com/company/team/team.yml': () => new Response(TEAM_YML),
      [`${API}/projects/85606680/forks?`]: () =>
        Response.json([
          fork(1, 'alice/rebased', { forks_count: 1 }),
          fork(2, 'bob/rebased'),
          fork(3, 'dave/rebased', { visibility: 'private' }),
          fork(4, 'erin/rebased', { pages_access_level: 'disabled' }),
          fork(5, 'gina/rebased'),
          fork(6, 'some-group/rebased', { namespace: { kind: 'group', path: 'some-group' } }),
        ]),
      [`${API}/projects/1/forks?`]: () =>
        Response.json([fork(7, 'frank-ext/rebased'), fork(8, 'project_7_bot/rebased')]),
      'https://alice.gitlab.io/rebased/': site('Alice'),
      'https://bob.gitlab.io/rebased/': site('bob'),
      'https://dave.gitlab.io/rebased/': site('dave'),
      'https://erin.gitlab.io/rebased/': site('erin'),
      'https://gina.gitlab.io/rebased/': site('gina', 2025),
      'https://some-group.gitlab.io/rebased/': site('some-group'),
      'https://frank-ext.gitlab.io/rebased/': site('frank-ext'),
      'https://project_7_bot.gitlab.io/rebased/': site('project_7_bot'),
      [`${API}/projects/gitlab-org`]: (init) =>
        init?.method === 'POST'
          ? Response.json({}, { status: 201 })
          : Response.json([
              { id: 43, author: { id: 9 }, body: '<!-- rebased-season-report -->\n\n```json\nnull\n```' },
              { id: 42, author: { id: 7 }, body: 'A test run' },
              { id: 41, author: { id: 7 }, body: LAST_POST },
            ]),
      [`${API}/user`]: () => Response.json({ id: 7 }),
      'https://rebased.example.com/stats': () => Response.json({ seasons: { 2026: SEASON } }),
      'https://analyticsdata.googleapis.com/': () =>
        Response.json({
          reports: [
            { rows: [ga4Row(['linkedin', 'social', 'launch\n/close @gitlab-org #1 | `x`'], 12)] },
            { rows: [moment('share', { method: 'native' }, 3), moment('share', { method: 'native' }, 2, 'date_range_1'), moment('share', { method: 'copy' }, 1), moment('share', { method: 'linkedin' }, 4), moment('share', { method: 'linkedin' }, 4, 'date_range_1'), moment('story_complete', {}, 5), moment('story_start', { from: 'play' }, 6), moment('story_start', { from: 'level' }, 2, 'date_range_1'), moment('story_start', {}, 3), moment('create_own', { placement: 'end' }, 2), moment('contribute_open', { placement: 'home', content_type: 'level_up' }, 1)] }, // biome-ignore format: one report a line
          ],
        }),
    });
    const reporting: Reporting = {
      send,
      gitlab: { api: API, token: 'a-gitlab-token' },
      service: { url: 'https://rebased.example.com', token: 'a-stats-token' },
      ga4: { property: '123', token: async () => 'a-ga4-token', quotaProject: 'a-project' },
      job: { url: 'https://gitlab.example.com/jobs/1', sha: 'abcdef0123456789' },
      now: NOW,
    };

    const body = await reportSeason(reporting);
    await postNote(body, reporting);

    const asked = (prefix: string) => sent.find(({ url }) => url.startsWith(prefix))?.init;
    expect(JSON.parse(String(asked('https://rebased.example.com/stats')?.body))).toEqual({
      team: ['bob'],
      forks: ['alice', 'bob', 'frank-ext', 'project_7_bot'],
    });
    expect(asked('https://rebased.example.com/stats')?.headers).toMatchObject({
      authorization: 'Bearer a-stats-token',
    });
    expect(
      JSON.parse(String(asked('https://analyticsdata.googleapis.com/')?.body)).requests[0].dimensionFilter,
    ).toEqual({
      filter: { fieldName: 'hostName', stringFilter: { value: 'rebased.example.com' } },
    });
    expect(
      JSON.parse(String(asked('https://analyticsdata.googleapis.com/')?.body)).requests[1].dimensions,
    ).toEqual(['eventName', 'customEvent:method', 'customEvent:from', 'customEvent:placement', 'customEvent:content_type'].map((name) => ({ name }))); // biome-ignore format: one line a line
    expect(asked('https://analyticsdata.googleapis.com/')?.headers).toMatchObject({
      authorization: 'Bearer a-ga4-token',
      'x-goog-user-project': 'a-project',
    });
    expect(body).toMatch(/^<!-- rebased-season-report -->\n\n## GitLab Rebased 2026 · week of 7 Dec\n/);
    expect(body).toContain(
      '**Total of published pages: 7** (+6 since [last week](https://gitlab.example.com/gitlab-org/developer-relations/contributor-success/team-task/-/issues/1051#note_41))', // biome-ignore format: one line a line
    );
    expect(body).toContain('| Everyone | 4 | 4 | 1 | **7** | +6 |\n| Team | 1 | 1 |  |  |  |\n| Community | 3 | 1 |  |  |  |'); // biome-ignore format: one table a line
    expect(body).toContain('| Started a gather | 6 | 75% | 2 never started | +5 |\n| Page live | 4 | **50%** | 2 failed or still running | +3 |'); // biome-ignore format: one table a line
    expect(body).toContain('| Page views by others | 9 | 7 |');
    expect(body).toContain('| Published pages seen by someone else | 3 of 4 |  |');
    expect(body).toContain('Views came from: linkedin 7, none 2');
    expect(body).toContain('| Share clicks: LinkedIn / X / native / link / copy / download | 4 / 0 / 3 / 0 / 1 / 0 | 4 / 0 / 2 / 0 / 0 / 0 | GA4, consenting visitors only |'); // biome-ignore format: one row a line
    expect(body).toContain('| Link previews (Slack, LinkedIn, …) | 3 (slack 3) | 0 | Store, everyone |');
    expect(body).toContain('| Views from social sites and shared links | 7 | 7 | Store, everyone |');
    expect(body).toContain('| Story finished / dashboard opened from the card | 5 / 0 | 0 / 0 |');
    expect(body).toContain('| Stories started (play / card / level) | 9 (6 / 0 / 0) | 2 (0 / 0 / 2) |');
    expect(body).toContain('| "Play your own" clicked (start / level / end) | 2 (0 / 0 / 2) | 0 (0 / 0 / 0) |');
    expect(body).toContain('| Contributor links followed (join / level up) | 1 (0 / 1) | 0 (0 / 0) |');
    expect(body).toContain('| linkedin | social | launchclose gitlab-org 1  x | 12 |');
    expect(body).toContain('[`abcdef01`](https://gitlab.example.com/gitlab-org/gitlab-rebased/-/commit/abcdef0123456789) | [Job log](https://gitlab.example.com/jobs/1) |'); // biome-ignore format: one row a line
    expect(body).not.toMatch(/alice|frank|gina/i);
    expect(body).not.toMatch(/@gitlab-org|\/close|#1/);
    expect(sent.at(-1)).toMatchObject({
      url: `${API}/projects/gitlab-org%2Fdeveloper-relations%2Fcontributor-success%2Fteam-task/issues/1051/notes`,
      init: { method: 'POST', body: JSON.stringify({ body }) },
    });
  });

  it('reads GA4 as the service account the CI job’s identity token is exchanged for', async () => {
    const { send, sent } = sending({
      'https://sts.googleapis.com/v1/token': () => Response.json({ access_token: 'a-federated-token' }),
      'https://iamcredentials.googleapis.com/': () => Response.json({ accessToken: 'a-ga4-token' }),
    });
    const federation = { provider: 'projects/1/locations/global/workloadIdentityPools/p/providers/gitlab', serviceAccount: 'report@p.iam.gserviceaccount.com', idToken: 'a-jwt' }; // biome-ignore format: one federation a line

    expect(await federatedToken(send, federation)).toBe('a-ga4-token');
    expect(JSON.parse(String(sent[0].init?.body))).toMatchObject({
      audience: `//iam.googleapis.com/${federation.provider}`,
      subjectToken: 'a-jwt',
    });
    expect(sent[1]).toMatchObject({
      url: expect.stringContaining('/serviceAccounts/report@p.iam.gserviceaccount.com:generateAccessToken'),
      init: { headers: expect.objectContaining({ authorization: 'Bearer a-federated-token' }) },
    });
  });
});

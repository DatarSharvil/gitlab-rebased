import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { UNSCOPED } from '~/cli/census';
import type { GitLabTransport } from '~/cli/client';
import { gather } from '~/cli/gather';
import { narrowed } from '~/cli/narrowing';
import type { PublishedData } from '~/cli/published_data';
import { publishedCorpus } from '~/cli/published_data_double';
import { ApiRequestError } from '~/cli/run/request_failure';
import { toMemory } from '~/cli/run/sink';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE, THE_SUBJECT_ID } from '~/cli/testing/gitlab_double';
import { silentLogger } from '~/cli/testing/silent_logger';
import { WORLD, type World, type WorldGroup, type WorldProject } from '~/cli/testing/world';
import { theMeters } from '../metrics/meters';
import type { Store } from '../serving/store';
import { accountIn, type Viewing } from '../serving/viewing';
import { THE_INSTANCE } from '../testing/authorisationDouble';
import { aStore } from '../testing/memoryStore';
import { scraped } from '../testing/scraped';
import { writtenLines } from '../testing/stdout';
import { type Answer, accepted } from './accepting';
import { CHECK_WITHIN_MS, NO_INSTANCE } from './checking';

const YEAR = '2026';

/** The subject of the corpus, as the instance it was gathered from would answer for that account. */
const THE_ACCOUNT = accountIn(publishedCorpus.user_info.id) ?? 0;
const THE_NAME = publishedCorpus.user_info.username;

const sending = (over: Partial<Viewing['viewer']> = {}): Viewing => ({
  instanceUrl: THE_INSTANCE.instanceUrl,
  viewer: { id: THE_ACCOUNT, username: THE_NAME, name: 'The Subject', avatarUrl: null, webUrl: null, ...over },
});

const sent = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  instanceUrl: THE_INSTANCE.instanceUrl,
  year: YEAR,
  report: publishedCorpus,
  ...over,
});

/** A body with a field left out rather than spelled as nothing, which is what JSON puts on a wire. */
const sentWithout = (left: string): Record<string, unknown> =>
  Object.fromEntries(Object.entries(sent()).filter(([field]) => field !== left));

/** Named for what a case does with it: a store of its own, holding nothing yet. */
const holding = (): Store => aStore();

/** What the sender was told: the address it is served at, or why it is not. */
const said = ({ body }: Answer): string => ('refused' in body ? body.refused : body.url);

let written: Record<string, unknown>[] = [];

beforeEach(() => {
  written = writtenLines();
});

afterEach(() => vi.restoreAllMocks());

describe('a report sent to the service', () => {
  it('is stored, and answers with the address it is served at', async () => {
    const store = holding();

    const answer = await accepted(sent(), sending(), store);

    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({ url: `/${THE_NAME}/${YEAR}` });
    expect((await store.find(THE_NAME, YEAR))?.report).toEqual(publishedCorpus);
  });

  it('is stored with what the service can vouch for about the run, rather than what it was told', async () => {
    const store = holding();

    await accepted(sent(), sending(), store, Date.parse('2027-03-04T05:06:07.000Z'));

    expect((await store.find(THE_NAME, YEAR))?.provenance).toEqual({
      instanceUrl: THE_INSTANCE.instanceUrl,
      gatheredAt: '2027-03-04T05:06:07.000Z',
      tokenOwner: 'subject',
    });
  });

  it('is stored as gathered by a token that was not the subject’s where it holds no private work', async () => {
    const store = holding();

    await accepted(sent({ report: narrowed(publishedCorpus) }), sending(), store);

    expect((await store.find(THE_NAME, YEAR))?.provenance.tokenOwner).toBe('other');
  });

  // Keyed on the subject and the year, so sending it again is that row rather than a second one.
  it('replaces the year it is of, a finished year still being gatherable again', async () => {
    const store = holding();

    await accepted(sent(), sending(), store);
    await accepted(sent(), sending(), store);

    expect(await store.list()).toHaveLength(1);
  });
});

describe('a report the service refuses', () => {
  it('is one sent by nobody the instance answered for, and nothing is stored', async () => {
    const store = holding();

    const answer = await accepted(sent(), undefined, store);

    expect(answer.status).toBe(401);
    expect(said(answer)).toContain('credential');
    expect(await store.list()).toEqual([]);
  });

  it.each([
    ['nothing at all', undefined, 'not an object'],
    ['something that is not a request body', 'a report, honest', 'not an object'],
    ['no report at all', sentWithout('report'), 'report'],
    ['no year, which no published file carries', sentWithout('year'), 'year'],
    ['a year that is not one', sent({ year: 'last' }), 'year'],
    ['no instance, an account number being one instance’s own', sentWithout('instanceUrl'), 'instanceUrl'],
  ])('is one carrying %s, named by the field', async (_case, body, named) => {
    const store = holding();

    const answer = await accepted(body, sending(), store);

    expect(answer.status).toBe(400);
    expect(said(answer)).toContain(named);
    expect(await store.list()).toEqual([]);
  });

  it('is one carrying a field this service has never heard of, named without its value', async () => {
    const secret = 'a-private-project-path';

    const answer = await accepted(sent({ gatheredAt: secret }), sending(), holding());

    expect(answer.status).toBe(400);
    expect(said(answer)).toContain('gatheredAt');
    expect(said(answer)).not.toContain(secret);
  });

  it('is one gathered from another instance than the service answers for', async () => {
    const answer = await accepted(sent({ instanceUrl: 'https://gitlab.elsewhere.example' }), sending(), holding());

    expect(answer.status).toBe(409);
    expect(said(answer)).toContain('instance');
  });

  it('is one the schemas catch against itself, which is a buggy sender and not a hostile one, named by field path', async () => {
    const wrong = { ...publishedCorpus, issues: { ...publishedCorpus.issues, publicIssues: [{}] } };

    const answer = await accepted(sent({ report: wrong }), sending(), holding());

    expect(answer.status).toBe(422);
    expect(said(answer)).toContain('issues.json: publicIssues');
  });

  it('is one whose report is not one, named by every file it is short of', async () => {
    const answer = await accepted(sent({ report: null }), sending(), holding());

    expect(answer.status).toBe(422);
    expect(said(answer)).toContain('user_info.json');
    expect(said(answer)).toContain('network_graph.json');
  });

  it('is one short of a file, the report being every file or none', async () => {
    const { epics, ...short } = publishedCorpus;

    const answer = await accepted(sent({ report: short }), sending(), holding());

    expect(answer.status).toBe(422);
    expect(said(answer)).toContain('epics.json');
    expect(epics).toBeDefined();
  });

  it('is one whose refusal quotes no value out of the report it rejected', async () => {
    const secret = 'a-private-project-path';

    const answer = await accepted(sent({ report: { ...publishedCorpus, user_info: [secret] } }), sending(), holding());

    expect(answer.status).toBe(422);
    expect(said(answer)).not.toContain(secret);
  });

  // The stable id and never the username in the payload: an account number cannot change hands.
  it('is one about an account the sender is not', async () => {
    const store = holding();

    const answer = await accepted(sent(), sending({ id: THE_ACCOUNT + 1 }), store);

    expect(answer.status).toBe(403);
    expect(said(answer)).toContain('subject');
    expect(await store.list()).toEqual([]);
  });

  it('is one claiming an account name the sender does not hold', async () => {
    const store = holding();

    const answer = await accepted(sent(), sending({ username: `not-${THE_NAME}` }), store);

    expect(answer.status).toBe(403);
    expect(await store.list()).toEqual([]);
  });

  it('is not one claiming that name in another case', async () => {
    const answer = await accepted(sent(), sending({ username: THE_NAME.toUpperCase() }), holding());

    expect(answer.status).toBe(200);
  });
});

const CHECKED = { REBASED_PUBLISH_CHECK: 'on' };

const A_PRIVATE_PROJECT: WorldProject = {
  id: 5,
  gid: 'gid://gitlab/Project/5',
  fullPath: 'open-group/a-private-project',
  name: 'a-private-project',
  visibility: 'private',
  group: WORLD.openGroup,
};

const MEMBERS_ONLY_WORK: WorldProject = {
  id: 6,
  gid: 'gid://gitlab/Project/6',
  fullPath: 'open-group/members-only-work',
  name: 'members-only-work',
  visibility: 'public',
  group: WORLD.openGroup,
  features: { issues: 'private', merge_requests: 'private' },
};

const inAGroup = (group: WorldGroup, id: number): WorldProject => ({
  id,
  gid: `gid://gitlab/Project/${id}`,
  fullPath: `${group.fullPath}/public-work`,
  name: 'public-work',
  visibility: 'public',
  group,
});

const ADDRESS_RESTRICTED_WORK = inAGroup(
  {
    id: 7,
    gid: 'gid://gitlab/Group/7',
    fullPath: 'address-restricted-group',
    visibility: 'public',
    ipRestrictionRanges: '192.0.2.0/24',
  },
  8,
);

const SHARE_LOCKED_WORK = inAGroup(
  {
    id: 9,
    gid: 'gid://gitlab/Group/9',
    fullPath: 'share-locked-group',
    visibility: 'public',
    shareWithGroupLock: true,
  },
  10,
);

const A_COLLEAGUE = 'a-colleague';

const THE_WORLD: World = {
  ...WORLD,
  groups: [...WORLD.groups, ADDRESS_RESTRICTED_WORK.group, SHARE_LOCKED_WORK.group],
  projects: [...WORLD.projects, A_PRIVATE_PROJECT, MEMBERS_ONLY_WORK, ADDRESS_RESTRICTED_WORK, SHARE_LOCKED_WORK],
  mergeRequests: [
    ...WORLD.mergeRequests,
    {
      ...WORLD.openMergeRequest,
      gid: 'gid://gitlab/MergeRequest/11',
      iid: '3',
      variant: 'Reviewed',
      author: A_COLLEAGUE,
      reviewers: [WORLD.username],
      relatedIssues: [],
    },
  ],
  collaborators: [{ username: A_COLLEAGUE, starred: [WORLD.openProject] }],
  starred: [WORLD.openProject],
};

const theInstance = (): GitLabTransport => gitlabDouble(NOTHING_FOREIGN_IS_READABLE, THE_WORLD);

const watching = (through: GitLabTransport = theInstance()) => {
  const asked: string[] = [];

  return {
    asked,
    through: {
      gql: (query, variables, signal) => {
        asked.push(query);
        return through.gql(query, variables, signal);
      },
      rest: (url, signal, auth) => {
        asked.push(url);
        return through.rest(url, signal, auth);
      },
    } satisfies GitLabTransport,
  };
};

let gathered: PublishedData;

beforeAll(async () => {
  const sink = toMemory();

  await gather({
    transport: theInstance(),
    config: { instanceUrl: WORLD.instanceUrl, username: WORLD.username, year: WORLD.year, publicOnly: false },
    sink,
    logger: silentLogger(),
    scope: UNSCOPED,
  });
  gathered = sink.report();
});

const itsSubject = (): Viewing => ({
  instanceUrl: WORLD.instanceUrl,
  viewer: {
    id: accountIn(THE_SUBJECT_ID) ?? 0,
    username: WORLD.username,
    name: 'A Test User',
    avatarUrl: null,
    webUrl: null,
  },
});

const checked = (
  report: PublishedData,
  {
    through = theInstance(),
    store = holding(),
    env = CHECKED,
  }: { through?: GitLabTransport; store?: Store; env?: Record<string, string> } = {},
): Promise<Answer> =>
  accepted(
    { instanceUrl: WORLD.instanceUrl, year: String(WORLD.year), report },
    itsSubject(),
    store,
    Date.now(),
    through,
    env,
  );

const publishedIn = async (store: Store): Promise<PublishedData | undefined> =>
  (await store.find(WORLD.username, String(WORLD.year)))?.report as PublishedData | undefined;

const movedTo = <Held extends { projectId: string }>(records: Held[], project: WorldProject): Held[] => {
  if (records.length === 0) throw new Error('The world gathers no such record to move');

  return records.map((record, at) => (at === 0 ? { ...record, projectId: project.gid } : record));
};

describe('a report checked against the instance', () => {
  it('is stored as gathered, where the instance returns everything it calls public as public', async () => {
    const store = holding();

    const answer = await checked(gathered, { store });

    expect(answer.status).toBe(200);
    expect(await publishedIn(store)).toEqual(gathered);
  });

  it.each([
    [
      'an issue in a private project',
      (report: PublishedData) => ({
        ...report,
        issues: { ...report.issues, publicIssues: movedTo(report.issues.publicIssues, A_PRIVATE_PROJECT) },
      }),
    ],
    [
      'a merge request in a private project',
      (report: PublishedData) => ({
        ...report,
        authored_merge_requests: {
          ...report.authored_merge_requests,
          publicMergeRequests: movedTo(report.authored_merge_requests.publicMergeRequests, A_PRIVATE_PROJECT),
        },
      }),
    ],
    [
      'an issue where only members see issues',
      (report: PublishedData) => ({
        ...report,
        issues: { ...report.issues, publicIssues: movedTo(report.issues.publicIssues, MEMBERS_ONLY_WORK) },
      }),
    ],
    [
      'a merge request where only members see merge requests',
      (report: PublishedData) => ({
        ...report,
        reviewed_merge_requests: {
          ...report.reviewed_merge_requests,
          publicMergeRequests: movedTo(report.reviewed_merge_requests.publicMergeRequests, MEMBERS_ONLY_WORK),
        },
      }),
    ],
    [
      'an issue in a public project whose group admits only some addresses',
      (report: PublishedData) => ({
        ...report,
        issues: { ...report.issues, publicIssues: movedTo(report.issues.publicIssues, ADDRESS_RESTRICTED_WORK) },
      }),
    ],
    [
      'a merge request in a public project whose group locks sharing',
      (report: PublishedData) => ({
        ...report,
        authored_merge_requests: {
          ...report.authored_merge_requests,
          publicMergeRequests: movedTo(report.authored_merge_requests.publicMergeRequests, SHARE_LOCKED_WORK),
        },
      }),
    ],
    [
      'a public node of the graph in a private project',
      (report: PublishedData) => ({
        ...report,
        network_graph: {
          ...report.network_graph,
          issues: report.network_graph.issues.map((node) =>
            node.isPrivate ? node : { ...node, projectGid: A_PRIVATE_PROJECT.gid },
          ),
        },
      }),
    ],
    [
      'a project that is not one',
      (report: PublishedData) => ({
        ...report,
        issues: {
          ...report.issues,
          publicIssues: movedTo(report.issues.publicIssues, { ...A_PRIVATE_PROJECT, gid: 'a-private-project' }),
        },
      }),
    ],
  ])('refuses a report with a record the instance does not return as public: %s', async (_case, tampered) => {
    const store = holding();

    const answer = await checked(tampered(gathered), { store });

    expect(answer.status).toBe(422);
    expect(said(answer)).toContain('Gather');
    expect(said(answer)).not.toMatch(/a-private-project|members-only-work|public-work|-group|gid:/);
    expect(await store.list()).toEqual([]);
  });

  it('checks every publish when the flag is set', async () => {
    const { asked, through } = watching();
    const store = holding();

    await checked(gathered, { through, store });
    const once = asked.length;
    await checked(gathered, { through, store });

    expect(once).toBeGreaterThan(0);
    expect(asked).toHaveLength(once * 2);
  });

  it.each([
    ['unset', {}],
    ['set to anything but on', { REBASED_PUBLISH_CHECK: 'true' }],
  ])('makes no call to the instance for a publish when the flag is %s', async (_case, env) => {
    const { asked, through } = watching();
    const store = holding();
    const unchecked = { ...gathered, user_info: { ...gathered.user_info, bio: 'Sent, and never asked about' } };

    const answer = await checked(unchecked, { through, store, env });

    expect(answer.status).toBe(200);
    expect(asked).toEqual([]);
    expect(await publishedIn(store)).toEqual(unchecked);
  });

  it('publishes the subject’s profile as the instance answered for the token', async () => {
    const store = holding();
    const claimed = { ...gathered.user_info, name: 'Somebody Grander', bio: 'A bio the instance never held' };

    await checked({ ...gathered, user_info: claimed }, { store });

    expect((await publishedIn(store))?.user_info).toEqual(gathered.user_info);
  });

  it('publishes other people’s profiles only as the instance returns them', async () => {
    const store = holding();
    const claimed = {
      users: [
        ...gathered.user_details.users.map((user) =>
          user.username === A_COLLEAGUE
            ? {
                ...user,
                jobTitle: 'Chief of Everything',
                organization: 'An organisation they never joined',
                starredProjects: [
                  ...user.starredProjects,
                  { name: 'a-private-project', fullPath: A_PRIVATE_PROJECT.fullPath },
                ],
              }
            : user,
        ),
        { ...gathered.user_details.users[0], username: 'somebody-no-record-names' },
      ],
    };

    await checked({ ...gathered, user_details: claimed }, { store });

    expect(gathered.user_details.users.find(({ username }) => username === A_COLLEAGUE)?.starredProjects).toEqual([
      { name: WORLD.openProject.name, fullPath: WORLD.openProject.fullPath },
    ]);
    expect((await publishedIn(store))?.user_details).toEqual(gathered.user_details);
  });

  describe('from an instance that is slow to answer', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    const answeredBy = (through: GitLabTransport) => {
      let answer: Answer | undefined;
      void checked(gathered, { through }).then((given) => {
        answer = given;
      });

      return () => answer;
    };

    it('answers the sender within the deadline, whatever the instance does', async () => {
      const answer = answeredBy({ gql: () => new Promise(() => undefined), rest: () => new Promise(() => undefined) });

      await vi.advanceTimersByTimeAsync(CHECK_WITHIN_MS);

      expect(answer()?.status).toBe(502);
    });

    it('asks the instance nothing more once the deadline has passed, however long it says to wait', async () => {
      const later = () =>
        Promise.reject(new ApiRequestError('429 Too Many Requests', { status: 429, retryAfterMs: 20_000 }));
      const { asked, through } = watching({ gql: later, rest: later });
      const answer = answeredBy(through);

      await vi.advanceTimersByTimeAsync(CHECK_WITHIN_MS);
      const byTheDeadline = asked.length;
      await vi.advanceTimersByTimeAsync(10 * 60_000);

      expect(answer()?.status).toBe(502);
      expect(asked).toHaveLength(byTheDeadline);
    });
  });

  it('refuses a report the instance did not answer for, and says so without blaming the report', async () => {
    const store = holding();
    const answer = await checked(gathered, { through: NO_INSTANCE, store });

    expect(answer.status).toBe(502);
    expect(said(answer)).toContain('instance');
    expect(await store.list()).toEqual([]);
  });
});

describe('what a sent report writes down', () => {
  const naming = new RegExp(`${THE_NAME}|${publishedCorpus.user_info.id}`);

  it('is one line for a report it accepted: the year and whose token gathered it, and nobody named', async () => {
    await accepted(sent(), sending(), holding());

    expect(written).toEqual([
      expect.objectContaining({ severity: 'INFO', message: 'Report accepted', year: YEAR, token_owner: 'subject' }),
    ]);
    expect(JSON.stringify(written)).not.toMatch(naming);
  });

  it.each([
    ['no credential', sent(), undefined],
    ['unreadable', sentWithout('year'), sending()],
    ['another instance', sent({ instanceUrl: 'https://gitlab.elsewhere.example' }), sending()],
    ['failed checks', sent({ report: { ...publishedCorpus, user_info: ['a-private-project-path'] } }), sending()],
    ['another account', sent(), sending({ id: THE_ACCOUNT + 1 })],
    ['another name', sent(), sending({ username: `not-${THE_NAME}` })],
  ] as const)('is one line for a report refused as %s, naming only why', async (reason, body, sender) => {
    await accepted(body, sender, holding());

    expect(written).toEqual([expect.objectContaining({ severity: 'INFO', message: 'Report refused', reason })]);
    expect(JSON.stringify(written)).not.toMatch(naming);
    expect(JSON.stringify(written)).not.toContain('a-private-project-path');
  });
});

describe('what a sent report is counted as', () => {
  const counted = (outcome: string) => scraped(theMeters, `rebased_reports_sent_total{outcome="${outcome}"}`);

  it('is accepted, where it was stored', async () => {
    const before = await counted('accepted');

    await accepted(sent(), sending(), holding());

    expect(await counted('accepted')).toBe(before + 1);
  });

  it.each([
    ['no credential', sent(), undefined],
    ['failed checks', sent({ report: { ...publishedCorpus, user_info: ['a-private-project-path'] } }), sending()],
    ['another account', sent(), sending({ id: THE_ACCOUNT + 1 })],
  ] as const)('is the reason it was refused, where it was refused as %s', async (reason, body, sender) => {
    const [before, acceptedBefore] = [await counted(reason), await counted('accepted')];

    await accepted(body, sender, holding());

    expect(await counted(reason)).toBe(before + 1);
    expect(await counted('accepted')).toBe(acceptedBefore);
  });
});

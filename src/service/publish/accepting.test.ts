import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { UNSCOPED } from '~/cli/census';
import { GitLabApiClient, type GitLabTransport } from '~/cli/client';
import { gather } from '~/cli/gather';
import type { PublishedData } from '~/cli/published_data';
import { CORPUS_INSTANCE, publicCorpus, publishedCorpus } from '~/cli/published_data_double';
import { aPause, type Pause } from '~/cli/rate_limit';
import { ApiRequestError } from '~/cli/run/request_failure';
import { toMemory } from '~/cli/run/sink';
import { batchesOver, timingOut } from '~/cli/testing/failing';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE, THE_SUBJECT_ID } from '~/cli/testing/gitlab_double';
import { silentLogger } from '~/cli/testing/silent_logger';
import {
  WORLD,
  type World,
  type WorldEpic,
  type WorldGroup,
  type WorldIssue,
  type WorldProject,
} from '~/cli/testing/world';
import { theMeters } from '../metrics/meters';
import { aRationing, type Rationing } from '../serving/rationing';
import { reportsIn } from '../serving/reports';
import type { Store } from '../serving/store';
import { accountIn, type Viewing } from '../serving/viewing';
import { aStore } from '../testing/memoryStore';
import { scraped } from '../testing/scraped';
import { writtenLines } from '../testing/stdout';
import { type Answer, accepted as accepting } from './accepting';
import { CHECK_WITHIN_MS } from './checking';

const YEAR = '2026';

type Given = Parameters<typeof accepting>;

const accepted = (
  sent: Given[0],
  sender: Given[1],
  store: Store,
  now?: Given[3],
  instance?: Given[4],
  env?: Given[5],
  rationing = aRationing(),
) => accepting(sent, sender, reportsIn(store), now, instance, env, rationing);

const THE_ACCOUNT = accountIn(publicCorpus.user_info.id) ?? 0;
const THE_NAME = publicCorpus.user_info.username;

const sending = (over: Partial<Viewing['viewer']> = {}): Viewing => ({
  instanceUrl: CORPUS_INSTANCE,
  viewer: {
    id: THE_ACCOUNT,
    username: THE_NAME,
    name: 'The Subject',
    avatarUrl: null,
    webUrl: null,
    joinedAt: publicCorpus.user_info.joinedAt,
    ...over,
  },
});

type Read = () => Promise<unknown>;

const arriving =
  (body: unknown): Read =>
  () =>
    Promise.resolve(body);

const aBody = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  instanceUrl: CORPUS_INSTANCE,
  year: YEAR,
  report: publicCorpus,
  ...over,
});

const sent = (over: Record<string, unknown> = {}): Read => arriving(aBody(over));

const sentWithout = (left: string): Read =>
  arriving(Object.fromEntries(Object.entries(aBody()).filter(([field]) => field !== left)));

const amended = (file: string, bucket: string, over: Record<string, unknown>): unknown => {
  const sets = publicCorpus as unknown as Record<string, Record<string, Record<string, unknown>[]>>;
  const [record, ...rest] = sets[file][bucket];

  if (record === undefined) throw new Error(`The corpus holds no ${bucket} in ${file} to move`);
  return { ...sets, [file]: { ...sets[file], [bucket]: [{ ...record, ...over }, ...rest] } };
};

type Linked = Record<string, string>;

const ELSEWHERE = 'https://gitlab.elsewhere.example';

const readdressed = (file: string, bucket: string, to: (record: Linked) => string): unknown => {
  const sets = publicCorpus as unknown as Record<string, Record<string, Linked[]>>;
  const record = sets[file][bucket].find(({ webUrl }) => webUrl !== undefined);

  if (record === undefined) throw new Error(`The corpus holds no ${bucket} in ${file} with an address`);
  const records = sets[file][bucket].map((each) => (each === record ? { ...each, webUrl: to(each) } : each));

  return { ...sets, [file]: { ...sets[file], [bucket]: records } };
};

const holding = (): Store => aStore();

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
    expect((await store.find(THE_NAME, YEAR))?.report).toEqual(publicCorpus);
  });

  it('is stored with what the service can vouch for about the run, rather than what it was told', async () => {
    const store = holding();

    await accepted(sent(), sending(), store, Date.parse('2027-03-04T05:06:07.000Z'));

    expect((await store.find(THE_NAME, YEAR))?.provenance).toEqual({
      instanceUrl: CORPUS_INSTANCE,
      gatheredAt: '2027-03-04T05:06:07.000Z',
    });
  });
});

describe('a report the service refuses', () => {
  it('is one sent from no session, and nothing is stored', async () => {
    const store = holding();

    const answer = await accepted(sent(), undefined, store);

    expect(answer.status).toBe(401);
    expect(said(answer)).toContain('Sign in');
    expect(await store.list()).toEqual([]);
  });

  it('reads no body before the sender is verified', async () => {
    const read = vi.fn(sent());

    await accepted(read, undefined, holding());

    expect(read).not.toHaveBeenCalled();
  });

  it.each([
    ['nothing at all', arriving(undefined), 'not an object'],
    ['no report at all', sentWithout('report'), 'report'],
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
    const wrong = { ...publicCorpus, issues: { ...publicCorpus.issues, publicIssues: [{}] } };

    const answer = await accepted(sent({ report: wrong }), sending(), holding());

    expect(answer.status).toBe(422);
    expect(said(answer)).toContain('issues.json: publicIssues');
  });

  it('is one whose report is not one, named by every file it is short of', async () => {
    const answer = await accepted(sent({ report: null }), sending(), holding());

    expect(answer.status).toBe(422);
    expect(said(answer)).toContain('user_info.json');
    expect(said(answer)).toContain('user_details.json');
  });

  it.each([
    ['a title', amended('issues', 'publicIssues', { title: 'x'.repeat(256) }), 'issues.json: publicIssues.[].title'],
  ])(
    'refuses a report with a string or a list longer than GitLab could have produced: %s',
    async (_case, report, named) => {
      const answer = await accepted(sent({ report }), sending(), holding());

      expect(answer.status).toBe(422);
      expect(said(answer)).toContain(named);
    },
  );

  it.each([
    ['below nothing', -1],
    ['in part', 1.5],
  ])('refuses a report counting %s', async (_case, commentCount) => {
    const answer = await accepted(
      sent({ report: amended('issues', 'publicIssues', { commentCount }) }),
      sending(),
      holding(),
    );

    expect(answer.status).toBe(422);
    expect(said(answer)).toContain('issues.json: publicIssues.[].commentCount');
  });

  it('is not one holding thousands of records, which a real year reaches and the reference run does not', async () => {
    const busy = Array.from({ length: 5000 }, () => publicCorpus.issues.publicIssues[0]);
    const report = { ...publicCorpus, issues: { ...publicCorpus.issues, publicIssues: busy } };

    expect((await accepted(sent({ report }), sending(), holding())).status).toBe(200);
  });

  it('is not one with a title as long as GitLab allows, counted in characters rather than UTF-16 units', async () => {
    const report = amended('issues', 'publicIssues', { title: '🦊'.repeat(255) });

    expect((await accepted(sent({ report }), sending(), holding())).status).toBe(200);
  });

  it('is one whose refusal quotes no value out of the report it rejected', async () => {
    const secret = 'a-private-project-path';

    const answer = await accepted(sent({ report: { ...publicCorpus, user_info: [secret] } }), sending(), holding());

    expect(answer.status).toBe(422);
    expect(said(answer)).not.toContain(secret);
  });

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

  it('keys a report on the account the instance answered for, not the id it was sent', async () => {
    const store = holding();
    const padded = { ...publicCorpus.user_info, id: `gid://gitlab/User/0${THE_ACCOUNT}` };

    await accepted(sent(), sending(), store);
    await accepted(sent({ report: { ...publicCorpus, user_info: padded } }), sending(), store);

    expect(await store.list()).toEqual([
      { subjectId: `gid://gitlab/User/${THE_ACCOUNT}`, username: THE_NAME, year: YEAR },
    ]);
  });

  it.each([
    ['still to come', { year: '2027' }, {}],
    ['before the instance says the account was created', {}, { joinedAt: '2027-01-01T00:00:00Z' }],
    ['before an account whose creation the instance gave no date for', {}, { joinedAt: 'a while back' }],
  ])('refuses a year the subject could not have worked in: %s', async (_case, envelope, viewer) => {
    const store = holding();

    const answer = await accepted(sent(envelope), sending(viewer), store, Date.parse('2026-12-31T23:59:59Z'));

    expect(answer.status).toBe(422);
    expect(said(answer)).toContain('year');
    expect(await store.list()).toEqual([]);
  });

  it('is not one of the year the account was created in, however late in it', async () => {
    const answer = await accepted(sent(), sending({ joinedAt: '2026-12-31T23:59:59Z' }), holding());

    expect(answer.status).toBe(200);
  });

  it('is not one of the current year, from its first instant in UTC', async () => {
    const answer = await accepted(sent(), sending(), holding(), Date.parse('2026-01-01T00:00:00Z'));

    expect(answer.status).toBe(200);
  });

  it.each([
    [
      'a public issue created the year before',
      amended('issues', 'publicIssues', { createdAt: '2025-12-31T23:59:59Z' }),
    ],
    ['a public epic created the year before', amended('epics', 'publicEpics', { createdAt: '2025-06-01T00:00:00Z' })],
    [
      'a merge request merged the year after',
      amended('authored_merge_requests', 'publicMergeRequests', { mergedAt: '2027-01-01T00:00:00Z' }),
    ],
    ['a merge request never merged', amended('assigned_merge_requests', 'publicMergeRequests', { mergedAt: null })],
    [
      'a contribution the year after',
      amended('contributions', 'publicContributions', { createdAt: '2027-01-01T00:00:00Z' }),
    ],
  ])('refuses a record outside its year: %s', async (_case, report) => {
    const store = holding();

    const answer = await accepted(sent({ report }), sending(), store);

    expect(answer.status).toBe(422);
    expect(said(answer)).toContain('year');
    expect(await store.list()).toEqual([]);
  });

  it('is not one holding a merge request opened the year before and merged in its own', async () => {
    const report = amended('authored_merge_requests', 'publicMergeRequests', { createdAt: '2025-01-01T00:00:00Z' });

    expect((await accepted(sent({ report }), sending(), holding())).status).toBe(200);
  });

  it.each([
    [
      'an issue at another instance',
      'issues',
      'publicIssues',
      ({ webUrl }: Linked) => webUrl.replace(CORPUS_INSTANCE, ELSEWHERE),
    ],
    [
      'an issue in another project',
      'issues',
      'publicIssues',
      ({ iid }: Linked) => `${CORPUS_INSTANCE}/someone/else/-/issues/${iid}`,
    ],
    ['an issue under another number', 'issues', 'publicIssues', ({ webUrl }: Linked) => `${webUrl}0`],
    [
      'a merge request at an issue’s address',
      'authored_merge_requests',
      'publicMergeRequests',
      ({ webUrl }: Linked) => webUrl.replace('merge_requests', 'issues'),
    ],
    [
      'an epic in another group',
      'epics',
      'publicEpics',
      ({ webUrl, groupFullPath }: Linked) => webUrl.replace(`/${groupFullPath}/`, '/someone-elses/'),
    ],
    [
      'a merge request at another instance',
      'authored_merge_requests',
      'publicMergeRequests',
      ({ webUrl }: Linked) => webUrl.replace(CORPUS_INSTANCE, ELSEWHERE),
    ],
    [
      'an epic climbing out of its group',
      'epics',
      'publicEpics',
      ({ webUrl }: Linked) => webUrl.replace('/groups/', '/groups/../../elsewhere/'),
    ],
  ])('refuses a record whose address is not the instance’s for it: %s', async (_case, file, bucket, at) => {
    const store = holding();

    const answer = await accepted(sent({ report: readdressed(file, bucket, at) }), sending(), store);

    expect(answer.status).toBe(422);
    expect(said(answer)).toContain('address');
    expect(said(answer)).not.toContain(ELSEWHERE);
    expect(await store.list()).toEqual([]);
  });

  it.each([
    ['an issue', 'issues', 'publicIssues', ({ webUrl }: Linked) => webUrl.replace('/-/issues/', '/-/work_items/')],
    ['an epic', 'epics', 'publicEpics', ({ webUrl }: Linked) => webUrl.replace('/-/epics/', '/-/work_items/')],
  ])('is not one holding %s at its work item address', async (_case, file, bucket, at) => {
    const answer = await accepted(sent({ report: readdressed(file, bucket, at) }), sending(), holding());

    expect(answer.status).toBe(200);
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

const A_PRIVATE_GROUP: WorldGroup = {
  id: 11,
  gid: 'gid://gitlab/Group/11',
  fullPath: 'a-private-group',
  visibility: 'private',
};

const A_CONFIDENTIAL_ISSUE: WorldIssue = {
  ...WORLD.openIssue,
  gid: 'gid://gitlab/Issue/800',
  iid: '8',
  variant: 'Elsewhere',
  confidential: true,
};
const AN_ISSUE_IN_A_PRIVATE_PROJECT: WorldIssue = {
  ...WORLD.openIssue,
  gid: 'gid://gitlab/Issue/900',
  variant: 'Elsewhere',
  project: A_PRIVATE_PROJECT,
};
const A_CONFIDENTIAL_EPIC: WorldEpic = { ...WORLD.epic, gid: 'gid://gitlab/Epic/1000', iid: '10', confidential: true };
const AN_EPIC_IN_A_PRIVATE_GROUP: WorldEpic = {
  ...WORLD.epic,
  gid: 'gid://gitlab/Epic/1100',
  iid: '11',
  group: A_PRIVATE_GROUP,
};

const THE_WORLD: World = {
  ...WORLD,
  groups: [...WORLD.groups, ADDRESS_RESTRICTED_WORK.group, SHARE_LOCKED_WORK.group, A_PRIVATE_GROUP],
  projects: [...WORLD.projects, A_PRIVATE_PROJECT, MEMBERS_ONLY_WORK, ADDRESS_RESTRICTED_WORK, SHARE_LOCKED_WORK],
  issues: [...WORLD.issues, A_CONFIDENTIAL_ISSUE, AN_ISSUE_IN_A_PRIVATE_PROJECT],
  epics: [...WORLD.epics, A_CONFIDENTIAL_EPIC, AN_EPIC_IN_A_PRIVATE_GROUP],
  mergeRequests: [
    ...WORLD.mergeRequests,
    {
      ...WORLD.openMergeRequest,
      gid: 'gid://gitlab/MergeRequest/11',
      iid: '3',
      variant: 'Reviewed',
      author: A_COLLEAGUE,
      reviewers: [WORLD.username],
    },
  ],
  collaborators: [{ username: A_COLLEAGUE, starred: [WORLD.openProject] }],
  starred: [WORLD.openProject],
};

const theInstance = (): GitLabTransport => gitlabDouble(NOTHING_FOREIGN_IS_READABLE, THE_WORLD);

const watching = (through: GitLabTransport = theInstance()) => {
  const asked: string[] = [];
  const auths: string[] = [];

  return {
    asked,
    auths,
    through: {
      gql: (query, variables, signal) => {
        asked.push(query);
        return through.gql(query, variables, signal);
      },
      rest: (url, signal, auth) => {
        asked.push(url);
        auths.push(auth);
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
    config: { instanceUrl: WORLD.instanceUrl, username: WORLD.username, year: WORLD.year, publicOnly: true },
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
    joinedAt: gathered.user_info.joinedAt,
  },
});

const checked = (
  report: PublishedData,
  {
    through = theInstance(),
    store = holding(),
    env = CHECKED,
    rationing = aRationing(),
    pause = aPause(),
  }: {
    through?: GitLabTransport;
    store?: Store;
    env?: Record<string, string>;
    rationing?: Rationing;
    pause?: Pause;
  } = {},
): Promise<Answer> =>
  accepted(
    arriving({ instanceUrl: WORLD.instanceUrl, year: String(WORLD.year), report }),
    itsSubject(),
    store,
    Date.now(),
    async () => ({ transport: through, pause }),
    env,
    rationing,
  );

const publishedIn = async (store: Store): Promise<PublishedData | undefined> =>
  (await store.find(WORLD.username, String(WORLD.year)))?.report as PublishedData | undefined;

const movedTo = <Held extends { projectId: string }>(records: Held[], project: WorldProject): Held[] => {
  if (records.length === 0) throw new Error('The world gathers no such record to move');

  return records.map((record, at) => (at === 0 ? { ...record, projectId: project.gid } : record));
};

const NOWHERE = '4040';

const renumbered = <Held extends object>(records: readonly Held[], iid: string): Held[] => {
  const at = records.findIndex((record) => 'webUrl' in record);

  if (at === -1) throw new Error('The world gathers no such record to move');
  return records.map((record, index) =>
    index === at && 'webUrl' in record
      ? { ...record, webUrl: String(record.webUrl).replace(/\d+$/, iid), ...('iid' in record && { iid }) }
      : record,
  );
};

const withFirst = <Held extends object>(records: readonly Held[], over: Partial<Held>): Held[] => {
  if (records.length === 0) throw new Error('The world gathers no such record to change');

  return records.map((record, at) => (at === 0 ? { ...record, ...over } : record));
};

describe('a report checked against the instance', () => {
  it('is stored as gathered, where the instance returns everything it calls public as public', async () => {
    const store = holding();

    const answer = await checked(gathered, { store });

    expect(answer.status).toBe(200);
    expect(await publishedIn(store)).toEqual(gathered);
  });

  it('is stored as gathered, where the instance times out on any batch of more than one record', async () => {
    const store = holding();
    const instance = timingOut(gitlabDouble(NOTHING_FOREIGN_IS_READABLE, THE_WORLD), batchesOver(1));
    let refused = 0;
    const through: GitLabTransport = {
      ...instance,
      gql: <T>(query: string, variables: Record<string, unknown>, signal: AbortSignal) =>
        instance.gql<T>(query, variables, signal).catch((error: unknown) => {
          refused++;
          throw error;
        }),
    };

    const answer = await checked(gathered, { through, store });

    expect(refused).toBeGreaterThan(0);
    expect(answer.status).toBe(200);
    expect(await publishedIn(store)).toEqual(gathered);
  });

  it('refuses a report carrying private work, naming where, without asking the instance about it', async () => {
    const { asked, through } = watching();
    const store = holding();
    const report = { ...gathered, run_capabilities: { ...gathered.run_capabilities, privateWork: true } };

    const answer = await checked(report, { through, store });

    expect(answer.status).toBe(422);
    expect(said(answer)).toContain('private work, in run_capabilities.privateWork');
    expect(asked).toEqual([]);
    expect(await store.list()).toEqual([]);
  });

  it('refuses a record the sender can read in a private project, claimed public under its own address', async () => {
    const store = holding();
    const [first, ...rest] = gathered.issues.publicIssues;
    const from = first.projectFullPath;
    const inPrivate = {
      ...first,
      iid: AN_ISSUE_IN_A_PRIVATE_PROJECT.iid,
      projectId: A_PRIVATE_PROJECT.gid,
      projectFullPath: A_PRIVATE_PROJECT.fullPath,
      projectName: A_PRIVATE_PROJECT.name,
      webUrl: first.webUrl.replace(`/${from}/`, `/${A_PRIVATE_PROJECT.fullPath}/`),
    };
    const report = { ...gathered, issues: { ...gathered.issues, publicIssues: [inPrivate, ...rest] } };

    const answer = await checked(report, { store });

    expect(answer.status).toBe(422);
    expect(await store.list()).toEqual([]);
  });

  it('is stored as gathered, where two epics in one group each name several participants', async () => {
    const store = holding();
    const another: WorldEpic = { ...WORLD.epic, gid: 'gid://gitlab/Epic/1200', iid: '12', participants: [A_COLLEAGUE] };
    const world: World = {
      ...THE_WORLD,
      epics: [
        ...THE_WORLD.epics.map((epic) =>
          epic.gid === WORLD.epic.gid ? { ...epic, participants: [WORLD.username, A_COLLEAGUE] } : epic,
        ),
        another,
      ],
    };
    const through = gitlabDouble(NOTHING_FOREIGN_IS_READABLE, world);
    const sink = toMemory();
    const config = { instanceUrl: WORLD.instanceUrl, username: WORLD.username, year: WORLD.year, publicOnly: true };

    await gather({ transport: through, config, sink, logger: silentLogger(), scope: UNSCOPED });
    const report = sink.report();

    expect(report.epics.publicEpics.map(({ participantUsernames }) => participantUsernames.length)).toEqual([2, 1]);
    expect((await checked(report, { through, store })).status).toBe(200);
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
      'an issue in a private project, under the id of a public one',
      (report: PublishedData) => ({
        ...report,
        issues: {
          ...report.issues,
          publicIssues: report.issues.publicIssues.map((issue, at) =>
            at === 0
              ? {
                  ...issue,
                  projectFullPath: A_PRIVATE_PROJECT.fullPath,
                  webUrl: issue.webUrl.replace(issue.projectFullPath, A_PRIVATE_PROJECT.fullPath),
                }
              : issue,
          ),
        },
      }),
    ],
    [
      'a confidential issue',
      (report: PublishedData) => ({
        ...report,
        issues: { ...report.issues, publicIssues: renumbered(report.issues.publicIssues, A_CONFIDENTIAL_ISSUE.iid) },
      }),
    ],
    [
      'a confidential epic',
      (report: PublishedData) => ({
        ...report,
        epics: { ...report.epics, publicEpics: renumbered(report.epics.publicEpics, A_CONFIDENTIAL_EPIC.iid) },
      }),
    ],
    [
      'an epic in a private group',
      (report: PublishedData) => ({
        ...report,
        epics: {
          ...report.epics,
          publicEpics: renumbered(report.epics.publicEpics, AN_EPIC_IN_A_PRIVATE_GROUP.iid).map((epic) => ({
            ...epic,
            webUrl: epic.webUrl.replace(`/${WORLD.openGroup.fullPath}/`, `/${A_PRIVATE_GROUP.fullPath}/`),
          })),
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

  it.each([
    [
      'a merge request',
      (report: PublishedData) => ({
        ...report,
        authored_merge_requests: {
          ...report.authored_merge_requests,
          publicMergeRequests: renumbered(report.authored_merge_requests.publicMergeRequests, NOWHERE),
        },
      }),
    ],
    [
      'an issue',
      (report: PublishedData) => ({
        ...report,
        issues: { ...report.issues, publicIssues: renumbered(report.issues.publicIssues, NOWHERE) },
      }),
    ],
    [
      'an epic',
      (report: PublishedData) => ({
        ...report,
        epics: { ...report.epics, publicEpics: renumbered(report.epics.publicEpics, NOWHERE) },
      }),
    ],
  ])('refuses a report with a record the instance does not return: %s', async (_case, tampered) => {
    const store = holding();

    const answer = await checked(tampered(gathered), { store });

    expect(answer.status).toBe(422);
    expect(said(answer)).toContain('Gather');
    expect(said(answer)).not.toContain(NOWHERE);
    expect(await store.list()).toEqual([]);
  });

  it.each([
    [
      'an issue’s author',
      (report: PublishedData) => ({
        ...report,
        issues: {
          ...report.issues,
          publicIssues: withFirst(report.issues.publicIssues, { authorUsername: A_COLLEAGUE }),
        },
      }),
    ],
    [
      'an issue’s assignees',
      (report: PublishedData) => ({
        ...report,
        issues: {
          ...report.issues,
          publicIssues: withFirst(report.issues.publicIssues, { assigneeUsernames: [A_COLLEAGUE] }),
        },
      }),
    ],
    [
      'a merge request’s author',
      (report: PublishedData) => ({
        ...report,
        authored_merge_requests: {
          ...report.authored_merge_requests,
          publicMergeRequests: withFirst(report.authored_merge_requests.publicMergeRequests, {
            authorUsername: A_COLLEAGUE,
          }),
        },
      }),
    ],
    [
      'a merge request’s reviewers',
      (report: PublishedData) => ({
        ...report,
        reviewed_merge_requests: {
          ...report.reviewed_merge_requests,
          publicMergeRequests: withFirst(report.reviewed_merge_requests.publicMergeRequests, {
            reviewerUsernames: [WORLD.username, A_COLLEAGUE],
          }),
        },
      }),
    ],
    [
      'an epic’s author',
      (report: PublishedData) => ({
        ...report,
        epics: { ...report.epics, publicEpics: withFirst(report.epics.publicEpics, { authorUsername: A_COLLEAGUE }) },
      }),
    ],
    [
      'an epic’s participants',
      (report: PublishedData) => ({
        ...report,
        epics: {
          ...report.epics,
          publicEpics: withFirst(report.epics.publicEpics, { participantUsernames: [A_COLLEAGUE] }),
        },
      }),
    ],
  ])('refuses a report naming people on a record differently from the instance: %s', async (_case, tampered) => {
    const store = holding();

    const answer = await checked(tampered(gathered), { store });

    expect(answer.status).toBe(422);
    expect(said(answer)).toContain('Gather');
    expect(said(answer)).not.toContain(A_COLLEAGUE);
    expect(await store.list()).toEqual([]);
  });

  it('asks about the sender’s account by its id, and sends no request as a bearer of the sender’s grant', async () => {
    const { asked, auths, through } = watching();

    await checked(gathered, { through });

    expect(asked).toContain(`${WORLD.instanceUrl}/api/v4/users/${accountIn(THE_SUBJECT_ID)}`);
    expect(asked.filter((url) => url.endsWith('/api/v4/user'))).toEqual([]);
    expect(auths).not.toContain('bearer');
  });

  it('refuses a report about an account the instance names differently', async () => {
    const store = holding();
    const report = { ...gathered, user_info: { ...gathered.user_info, username: 'a-new-name' } };
    const sender = { ...itsSubject(), viewer: { ...itsSubject().viewer, username: 'a-new-name' } };
    const body = arriving({ instanceUrl: WORLD.instanceUrl, year: String(WORLD.year), report });

    const account = async () => ({ transport: theInstance(), pause: aPause() });
    const answer = await accepted(body, sender, store, Date.now(), account, CHECKED);

    expect(answer.status).toBe(422);
    expect(await store.list()).toEqual([]);
  });

  it('answers that the check cannot run where the service account is withheld, and stores nothing', async () => {
    const store = holding();

    const answer = await accepted(sent(), sending(), store, undefined, undefined, CHECKED);

    expect(answer.status).toBe(503);
    expect(said(answer)).toContain('cannot');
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

  it.each([['set to anything but on', { REBASED_PUBLISH_CHECK: 'true' }]])(
    'makes no call to the instance for a publish when the flag is %s',
    async (_case, env) => {
      const { asked, through } = watching();
      const store = holding();
      const unchecked = { ...gathered, user_info: { ...gathered.user_info, bio: 'Sent, and never asked about' } };

      const answer = await checked(unchecked, { through, store, env });

      expect(answer.status).toBe(200);
      expect(asked).toEqual([]);
      expect(await publishedIn(store)).toEqual(unchecked);
    },
  );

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

    const inGroups = (count: number): World => {
      const work = Array.from({ length: count }, (_, at) =>
        inAGroup(
          { id: 100 + at, gid: `gid://gitlab/Group/${100 + at}`, fullPath: `group-${at}`, visibility: 'public' },
          200 + at,
        ),
      );

      return {
        ...THE_WORLD,
        groups: [...THE_WORLD.groups, ...work.map(({ group }) => group)],
        projects: [...THE_WORLD.projects, ...work],
        issues: [
          ...THE_WORLD.issues,
          ...work.map((project, at) => ({ ...WORLD.openIssue, gid: `gid://gitlab/Issue/${300 + at}`, project })),
        ],
      };
    };

    const A_ROUND_MS = 1000;

    const roundsFor = async (world: World): Promise<number> => {
      const sink = toMemory();
      const config = { instanceUrl: WORLD.instanceUrl, username: WORLD.username, year: WORLD.year, publicOnly: true };
      const instance = gitlabDouble(NOTHING_FOREIGN_IS_READABLE, world);

      vi.useRealTimers();
      await gather({ transport: instance, config, sink, logger: silentLogger(), scope: UNSCOPED });
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const late = <T>(asked: () => Promise<T>): Promise<T> =>
        new Promise((resolve, reject) => setTimeout(() => asked().then(resolve, reject), A_ROUND_MS));
      let answer: Answer | undefined;
      let rounds = 0;

      void checked(sink.report(), {
        through: {
          gql: (query, variables, signal) => late(() => instance.gql(query, variables, signal)),
          rest: (url, signal, auth) => late(() => instance.rest(url, signal, auth)),
        },
      }).then((given) => {
        answer = given;
      });
      while (answer === undefined && rounds * A_ROUND_MS < CHECK_WITHIN_MS) {
        await vi.advanceTimersByTimeAsync(A_ROUND_MS);
        rounds += 1;
      }
      expect(answer?.status).toBe(200);
      return rounds;
    };

    it('checks a report naming forty groups within the deadline, from an instance a second slow on every answer', async () => {
      expect(await roundsFor(inGroups(40))).toBeLessThan(CHECK_WITHIN_MS / A_ROUND_MS);
    });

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

  describe('from an instance that limits its rate', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('waits out more 429s than the client has attempts, writing down the requests as though none came', async () => {
      const limited = { every: 1, times: GitLabApiClient.MAX_ATTEMPTS + 1, headers: () => ({ 'retry-after': '1' }) };
      const unlimited = watching();

      await checked(gathered, { through: unlimited.through });
      const answering = checked(gathered, {
        through: gitlabDouble({ ...NOTHING_FOREIGN_IS_READABLE, rateLimited: limited }, THE_WORLD),
      });
      await vi.advanceTimersByTimeAsync(CHECK_WITHIN_MS);

      expect((await answering).status).toBe(200);
      expect(written).toEqual([
        expect.objectContaining({ message: 'Report accepted', requests: unlimited.asked.length }),
        expect.objectContaining({ message: 'Report accepted', requests: unlimited.asked.length }),
      ]);
    });

    it('waits for the window it shares with the server runs, past its deadline where they have filled it', async () => {
      const pause = aPause({ perMinute: 1 });
      const { asked, through } = watching();

      await pause.through(through).rest(`${WORLD.instanceUrl}/api/v4/user`, AbortSignal.timeout(1), 'private-token');
      const answering = checked(gathered, { through, pause });
      await vi.advanceTimersByTimeAsync(CHECK_WITHIN_MS);

      expect((await answering).status).toBe(502);
      expect(asked).toHaveLength(1);
    });
  });

  it('refuses a report the instance did not answer for, and says so without blaming the report', async () => {
    const store = holding();
    const refused = () => Promise.reject(new ApiRequestError('401 Unauthorized', { status: 401 }));
    const answer = await checked(gathered, { through: { gql: refused, rest: refused }, store });

    expect(answer.status).toBe(502);
    expect(said(answer)).toContain('instance');
    expect(await store.list()).toEqual([]);
  });
});

const TEN_MINUTES = 10 * 60_000;

describe('how often a viewer may publish', () => {
  it('refuses a second publish within the cooldown', async () => {
    let at = Date.now();
    const rationing = aRationing(() => at);
    const store = holding();
    const { asked, through } = watching();

    const first = await checked(gathered, { store, rationing });
    at += TEN_MINUTES - 1;
    const second = await checked(gathered, { through, store, rationing });
    at += 1;
    const third = await checked(gathered, { store, rationing });

    expect([first.status, second.status, third.status]).toEqual([200, 429, 200]);
    expect(asked).toEqual([]);
  });

  it('refuses a publish sent while the viewer’s last one is still being checked', async () => {
    const rationing = aRationing();

    const both = await Promise.all([checked(gathered, { rationing }), checked(gathered, { rationing })]);

    expect(both.map(({ status }) => status).sort()).toEqual([200, 429]);
  });

  it('starts no cooldown for a publish it refused', async () => {
    const rationing = aRationing();
    const tampered = { ...gathered, issues: { ...gathered.issues, publicIssues: movedTo(gathered.issues.publicIssues, A_PRIVATE_PROJECT) } }; // biome-ignore format: one case a line

    expect((await checked(tampered, { rationing })).status).toBe(422);
    expect((await checked(gathered, { rationing })).status).toBe(200);
  });
});

describe('what a sent report writes down', () => {
  const naming = new RegExp(`${THE_NAME}|${publicCorpus.user_info.id}`);

  it('is one line for a report it accepted: the year, and nobody named', async () => {
    await accepted(sent(), sending(), holding());

    expect(written).toEqual([expect.objectContaining({ severity: 'INFO', message: 'Report accepted', year: YEAR })]);
    expect(JSON.stringify(written)).not.toMatch(naming);
  });

  it.each([
    ['no credential', sent(), undefined],
    ['unreadable', sentWithout('year'), sending()],
    ['another instance', sent({ instanceUrl: 'https://gitlab.elsewhere.example' }), sending()],
    ['failed checks', sent({ report: { ...publicCorpus, user_info: ['a-private-project-path'] } }), sending()],
    ['another account', sent(), sending({ id: THE_ACCOUNT + 1 })],
    ['another name', sent(), sending({ username: `not-${THE_NAME}` })],
    ['impossible year', sent(), sending({ joinedAt: '2027-01-01T00:00:00Z' })],
    [
      'outside its year',
      sent({ report: amended('issues', 'publicIssues', { createdAt: '2025-01-01T00:00:00Z' }) }),
      sending(),
    ],
    ['another address', sent({ report: readdressed('issues', 'publicIssues', () => ELSEWHERE) }), sending()],
    ['private work', sent({ report: publishedCorpus }), sending()],
    ['instance unanswered', sent(), 'unanswered'],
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

  it.each([['no credential', sent(), undefined]] as const)(
    'is the reason it was refused, where it was refused as %s',
    async (reason, body, sender) => {
      const [before, acceptedBefore] = [await counted(reason), await counted('accepted')];

      await accepted(body, sender, holding());

      expect(await counted(reason)).toBe(before + 1);
      expect(await counted('accepted')).toBe(acceptedBefore);
    },
  );
});

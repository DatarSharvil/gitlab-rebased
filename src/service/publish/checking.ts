import { z } from 'zod';
import { UNSCOPED } from '~/cli/census';
import { GitLabApiClient, type GitLabTransport, httpTransport } from '~/cli/client';
import type { ETLConfig } from '~/cli/config';
import { GroupInfoClient } from '~/cli/groups/group_info_client';
import { MERGE_REQUEST_VARIANTS } from '~/cli/merge_request/merge_request_variants';
import { ProjectInfoClient } from '~/cli/projects/project_info_client';
import { classify, ISSUE, MERGE_REQUEST, type RecordKind } from '~/cli/publishability/privacy';
import { stripMarkupOpeners } from '~/cli/publishability/strip_markup';
import type { PublishedData } from '~/cli/published_data';
import { Gathered } from '~/cli/run/gathered';
import { ApiRequestError } from '~/cli/run/request_failure';
import { toMemory } from '~/cli/run/sink';
import { UserDetailsETLProcessor } from '~/cli/user_info/user_details_etl';
import { userInfoSchema } from '~/cli/user_info/user_etl';
import { instanceAvatarUrl } from '~/shared/handleAvatarUrl';
import { itemised } from '~/web/projections/population';
import type { Application } from '../authorising/authorisation';
import { credentialPresented } from '../authorising/authorisation';
import { SAYS_NOTHING } from '../running/gathering';
import { anAddress, subjectIdOf, type Viewing } from '../serving/viewing';
import { recordsReturned } from './records';

const PUBLISH_CHECK = 'REBASED_PUBLISH_CHECK';

export const publishesChecked = (env: Record<string, string | undefined> = process.env): boolean =>
  env[PUBLISH_CHECK] === 'on';

export const NO_INSTANCE: GitLabTransport = {
  gql: () => Promise.reject(new ApiRequestError('No credential to ask the instance with', { status: 401 })),
  rest: () => Promise.reject(new ApiRequestError('No credential to ask the instance with', { status: 401 })),
};

export const askingAs = (application: Application | undefined, headers: Headers): GitLabTransport => {
  const presented = credentialPresented(headers.get('authorization'));

  if (application === undefined || presented === undefined) return NO_INSTANCE;
  return httpTransport(presented.accessToken, application.instanceUrl, 'bearer');
};

export const CHECK_WITHIN_MS = 30_000;

const PAST_THE_DEADLINE = new ApiRequestError('The publish check ran out of time', { status: 408 });

const until = (instance: GitLabTransport, deadline: AbortSignal): GitLabTransport => ({
  gql: (query, variables, signal) =>
    deadline.aborted
      ? Promise.reject(PAST_THE_DEADLINE)
      : instance.gql(query, variables, AbortSignal.any([signal, deadline])),
  rest: (url, signal, auth) =>
    deadline.aborted
      ? Promise.reject(PAST_THE_DEADLINE)
      : instance.rest(url, AbortSignal.any([signal, deadline]), auth),
});

const counted = (instance: GitLabTransport): { readonly through: GitLabTransport; readonly requests: () => number } => {
  let requests = 0;

  return {
    through: {
      gql: (query, variables, signal) => {
        requests += 1;
        return instance.gql(query, variables, signal);
      },
      rest: (url, signal, auth) => {
        requests += 1;
        return instance.rest(url, signal, auth);
      },
    },
    requests: () => requests,
  };
};

const A_PROJECT = /^gid:\/\/gitlab\/Project\/\d+$/;

const claimsIn = (report: PublishedData): (readonly [string, RecordKind])[] => [
  ...itemised(report.issues).map(({ projectId }) => [projectId, ISSUE] as const),
  ...MERGE_REQUEST_VARIANTS.flatMap(({ file }) =>
    itemised(report[file]).map(({ projectId }) => [projectId, MERGE_REQUEST] as const),
  ),
  ...report.network_graph.issues.flatMap((node) => (node.isPrivate ? [] : [[node.projectGid, ISSUE] as const])),
  ...report.network_graph.mergeRequests.flatMap((node) =>
    node.isPrivate ? [] : [[node.projectGid, MERGE_REQUEST] as const],
  ),
];

const subjectSchema = z.object({
  id: z.number().int().positive(),
  username: z.string().min(1),
  name: z.string(),
  avatar_url: z.string().nullish(),
  web_url: z.string(),
  created_at: z.string(),
  bio: z.string().nullish(),
});

const DISAGREES = { refused: 'instance disagrees' } as const;

export type Checked = { readonly report: PublishedData; readonly requests: number } | typeof DISAGREES;

const checking = async (
  instance: GitLabTransport,
  sender: Viewing,
  report: PublishedData,
  year: number,
): Promise<{ readonly report: PublishedData } | typeof DISAGREES> => {
  const { instanceUrl } = sender;
  const config: ETLConfig = { token: '', instanceUrl, username: sender.viewer.username, year, publicOnly: false };
  const client = new GitLabApiClient('', instanceUrl, SAYS_NOTHING, instance);
  const projects = new ProjectInfoClient(client, SAYS_NOTHING, config);
  const groups = new GroupInfoClient(client, SAYS_NOTHING, config);
  const claims = claimsIn(report);

  if (claims.some(([projectId]) => !A_PROJECT.test(projectId))) return DISAGREES;

  const returnedAsPublic = async ([projectId, kind]: readonly [string, RecordKind]): Promise<boolean> => {
    const found = await projects.getProjectInfoByProjectId(projectId);

    if (found === undefined) return false;
    const facts = { confidential: false, projectPath: found.fullPath, groupRef: found.group?.fullPath };

    return !(await classify(kind, facts, projects, groups)).isPrivate;
  };

  await projects.prefetchProjectsByProjectId(claims.map(([projectId]) => projectId));
  const distinct = new Map(claims.map((claim) => [`${claim[0]} ${claim[1].noun}`, claim])).values();
  const [classified, returned] = await Promise.all([
    Promise.all([...distinct].map(returnedAsPublic)),
    recordsReturned(report, anAddress(instanceUrl) ?? '', { client, projects, groups }),
  ]);

  if (!classified.every(Boolean) || !returned) return DISAGREES;

  const who = subjectSchema.parse(await client.fetchRest(`${instanceUrl}/api/v4/user`, 'bearer'));

  if (who.id !== sender.viewer.id) return DISAGREES;

  const gathered = new Gathered();

  for (const file of ['issues', 'epics', 'reviewed_merge_requests', 'authored_merge_requests'] as const) {
    gathered.add(file, report[file]);
  }

  const userDetails = await new UserDetailsETLProcessor({
    client,
    logger: SAYS_NOTHING,
    config,
    sink: toMemory(),
    gathered,
    projectInfoClient: projects,
    groupInfoClient: groups,
    scope: UNSCOPED,
  }).process();

  const userInfo = userInfoSchema.parse(
    stripMarkupOpeners({
      id: subjectIdOf(who.id),
      username: who.username,
      name: who.name,
      avatarUrl: instanceAvatarUrl(who.avatar_url ?? null, instanceUrl),
      webUrl: who.web_url,
      joinedAt: who.created_at,
      bio: who.bio ?? '',
    }).value,
  );

  return { report: { ...report, user_info: userInfo, user_details: userDetails } };
};

export const checkedAgainst = async (
  instance: GitLabTransport,
  sender: Viewing,
  report: PublishedData,
  year: number,
): Promise<Checked> => {
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), CHECK_WITHIN_MS);
  const late = new Promise<never>((_, reject) => {
    deadline.signal.addEventListener('abort', () => reject(PAST_THE_DEADLINE), { once: true });
  });

  const asking = counted(until(instance, deadline.signal));

  try {
    const checked = await Promise.race([checking(asking.through, sender, report, year), late]);

    return 'refused' in checked ? checked : { ...checked, requests: asking.requests() };
  } finally {
    clearTimeout(timer);
  }
};

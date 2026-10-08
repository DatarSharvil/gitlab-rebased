import { analyzeDocument } from 'graphql-request';
import { CONNECTION_PAGE, type GitLabTransport, type TokenAuth } from '../client';
import { MERGE_REQUEST_BATCH } from '../run/batching';
import { ApiRequestError, requestFailure, requestLabel } from '../run/request_failure';
import { boundedTo, PAGE_SIZE, pageFrom, withinBound } from './connections';
import { timeoutErrors } from './graphql_responses';
import { NOT_A_PERSONAL_ACCESS_TOKEN, NOT_AN_OAUTH_TOKEN, OAUTH_TOKEN_INFO } from './token_endpoints';
import type { World, WorldEpic, WorldGroup, WorldIssue, WorldMergeRequest, WorldProject } from './world';
import { WORLD } from './world';

export interface DoubleOptions {
  unreachable?: string[];
  nullRoots?: string[];
  refusedRoutes?: string[];
  /** Also nulls `LinkedWorkItemType` silently, which is why it is no `refusedRoutes` entry. */
  granularToken?: boolean;
  /** Described by Doorkeeper's route alone: the personal access token route is for a token of another class. */
  oauthToken?: boolean;
  timesOutOver?: number;
  slowConnections?: readonly SlowConnection[];
  rateLimited?: {
    readonly every: number;
    readonly times: number;
    readonly headers: (at: number) => Record<string, string>;
  };
}

export interface SlowConnection {
  readonly record: string;
  readonly connection: 'notes' | 'commits' | 'pipelines';
  readonly timesOutOver: number;
}

const TIMED_OUT = (field: string): ApiRequestError => {
  const errors = timeoutErrors(field).map(({ message }) => ({ message, extensions: {} }));
  return new ApiRequestError(errors.map(({ message }) => message).join('; '), { status: 200, graphQLErrors: errors });
};

const BATCHED = /(\w+)\((?:iids|ids|usernames): \$|(epic)\(iid: \$/;

const BATCHED_ON: Readonly<Record<string, string>> = {
  issues: 'Project',
  mergeRequests: 'Project',
  epic: 'Group',
  projects: 'Query',
  users: 'Query',
};

const askedAtOnce = (document: string, variables: Record<string, unknown>): number =>
  Math.max(
    [...document.matchAll(/: epic\(iid: \$/g)].length,
    ...Object.values(variables).map((value) => (Array.isArray(value) ? value.length : 0)),
  );

const batchTimedOut = (document: string, variables: Record<string, unknown>, over: number | undefined) => {
  if (over === undefined || askedAtOnce(document, variables) <= over) {
    return undefined;
  }

  const [, field = 'nodes', epic] = BATCHED.exec(document) ?? [];
  const named = epic ?? field;
  return TIMED_OUT(`${BATCHED_ON[named] ?? 'Query'}.${named}`);
};

const pageAsked = (variables: Record<string, unknown>): number =>
  typeof variables.first === 'number' ? variables.first : PAGE_SIZE;

const CONNECTIONS_ASKED: Readonly<
  Record<
    string,
    {
      readonly of: 'MergeRequest' | 'Issue';
      readonly asks: (variables: Record<string, unknown>) => [SlowConnection['connection'], number][];
    }
  >
> = {
  GetMRActivity: {
    of: 'MergeRequest',
    asks: (variables) => [
      ...(variables.withNotes === true ? [['notes', CONNECTION_PAGE] as ['notes', number]] : []),
      ...(variables.withCommits === true ? [['commits', CONNECTION_PAGE] as ['commits', number]] : []),
      ['pipelines', CONNECTION_PAGE],
    ],
  },
  MRComments: { of: 'MergeRequest', asks: (variables) => [['notes', pageAsked(variables)]] },
  MRCommits: { of: 'MergeRequest', asks: (variables) => [['commits', pageAsked(variables)]] },
  MRPipelines: { of: 'MergeRequest', asks: (variables) => [['pipelines', pageAsked(variables)]] },
  IssueNotes: { of: 'Issue', asks: () => [['notes', CONNECTION_PAGE]] },
  IssueComments: { of: 'Issue', asks: (variables) => [['notes', pageAsked(variables)]] },
};

const REFUSED = (route: string): ApiRequestError =>
  new ApiRequestError(`403 Forbidden — insufficient_granular_scope [insufficient_granular_scope] (${route})`, {
    status: 403,
  });

const NO_SUCH_THING = (what: string): ApiRequestError =>
  new ApiRequestError(`The GitLab double has no ${what} in the world it answers for.`, { status: 501 });

const gidTail = (value: string): string => value.split('/').pop() ?? value;

const operationNames = new Map<string, string>();

const operationOf = (document: string): string => {
  const known = operationNames.get(document);
  if (known !== undefined) {
    return known;
  }

  const name = analyzeDocument(document).operationName ?? 'anonymous';
  operationNames.set(document, name);
  return name;
};

const CALLS_PER_DOCUMENT: readonly {
  /** Per type and field, and nowhere in the schema (#161). */
  readonly field: string;
  readonly records: (variables: Record<string, unknown>) => number;
  readonly refusal: string;
}[] = [
  {
    // `Issue.relatedMergeRequests`, checked against gitlab.com/api/graphql on 2026-09-15.
    field: 'relatedMergeRequests',
    records: (variables) => ((variables.iids as string[] | undefined) ?? [variables.iid]).length,
    refusal: '"relatedMergeRequests" field can be requested only for 1 Issue(s) at a time.',
  },
];

// A 200 carrying one error per call past the first, not a status — a hundred records answered for one of them.
const calledTooOften = (document: string, variables: Record<string, unknown>): ApiRequestError | undefined => {
  for (const { field, records, refusal } of CALLS_PER_DOCUMENT) {
    const refused = document.includes(field) ? records(variables) - 1 : 0;
    if (refused > 0) {
      const errors = Array.from({ length: refused }, () => ({ message: refusal, extensions: {} }));
      return new ApiRequestError(errors.map(({ message }) => message).join('; '), {
        status: 200,
        graphQLErrors: errors,
      });
    }
  }

  return undefined;
};

// 294 of the 353 links one run read were issue-to-issue and of the type the graph draws.
const LINK_KINDS: readonly (readonly [string, string, number])[] = [
  ['relates_to', 'issue', 294],
  ['blocks', 'issue', 25],
  ['is_blocked_by', 'issue', 22],
  ['relates_to', 'incident', 4],
  ['relates_to', 'epic', 4],
  ['relates_to', 'task', 2],
  ['blocks', 'key_result', 1],
  ['relates_to', 'objective', 1],
];

const LINKS_READ = LINK_KINDS.reduce((sum, [, , weight]) => sum + weight, 0);

const linkKind = (index: number): { link_type: string; issue_type: string } => {
  let remaining = index % LINKS_READ;
  for (const [link_type, issue_type, weight] of LINK_KINDS) {
    remaining -= weight;
    if (remaining < 0) {
      return { link_type, issue_type };
    }
  }
  return { link_type: 'relates_to', issue_type: 'issue' };
};

/** The same kind under the name the work item schema gives it: `key_result` is `Key Result` there. */
const workItemTypeName = (issueType: string): string =>
  issueType
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

const byIid = <T>(records: readonly T[], within: (record: T) => string, iid: (record: T) => string) => {
  const held = new Map<string, Map<string, T>>();
  for (const record of records) {
    const inside = held.get(within(record)) ?? new Map<string, T>();
    inside.set(iid(record), record);
    held.set(within(record), inside);
  }
  return held;
};

const indexed = (world: World) => {
  const projectsByPath = new Map(world.projects.map((project) => [project.fullPath, project]));
  // Both spellings, because a project arrives as a numeric id from REST and as a gid from GraphQL.
  const projectsById = new Map(
    world.projects.flatMap((project) => [[String(project.id), project] as const, [project.gid, project] as const]),
  );
  const groupsByPath = new Map(world.groups.map((group) => [group.fullPath, group]));
  const groupsById = new Map(world.groups.map((group) => [String(group.id), group]));
  const issuesByGid = new Map(world.issues.map((issue) => [issue.gid, issue]));
  const mergeRequestsByGid = new Map(world.mergeRequests.map((mergeRequest) => [mergeRequest.gid, mergeRequest]));

  const issuesIn = byIid(
    world.issues,
    (issue) => issue.project.fullPath,
    (issue) => issue.iid,
  );
  const mergeRequestsIn = byIid(
    world.mergeRequests,
    (mergeRequest) => mergeRequest.project.fullPath,
    (mergeRequest) => mergeRequest.iid,
  );
  const epicsIn = byIid(
    world.epics,
    (epic) => epic.group.fullPath,
    (epic) => epic.iid,
  );

  const starredBy = new Map<string, readonly WorldProject[]>([
    ...world.collaborators.map((collaborator) => [collaborator.username, collaborator.starred] as const),
    [world.username, world.starred],
  ]);

  return {
    projectsByPath,
    projectsById,
    groupsByPath,
    groupsById,
    issuesByGid,
    mergeRequestsByGid,
    issuesIn,
    mergeRequestsIn,
    epicsIn,
    starredBy,
  };
};

export const THE_SUBJECT_ID = 'gid://gitlab/User/1';

export const gitlabDouble = (
  {
    unreachable = [],
    nullRoots = [],
    refusedRoutes = [],
    granularToken = false,
    oauthToken = false,
    timesOutOver,
    slowConnections = [],
    rateLimited,
  }: DoubleOptions = {},
  world: World = WORLD,
): GitLabTransport => {
  const unreachableRefs = new Set(unreachable.map((entry) => entry.split(':').slice(1).join(':')));
  const isUnreachable = (ref: string | undefined): boolean =>
    ref !== undefined && (unreachableRefs.has(ref) || unreachableRefs.has(gidTail(ref)));

  const held = indexed(world);

  const connectionTimedOut = (name: string, variables: Record<string, unknown>): ApiRequestError | undefined => {
    const asked = CONNECTIONS_ASKED[name];
    if (asked === undefined) {
      return undefined;
    }

    const path = String(variables.fullPath ?? '');
    const within = asked.of === 'MergeRequest' ? held.mergeRequestsIn.get(path) : held.issuesIn.get(path);
    const iids = (variables.iids as string[] | undefined) ?? [String(variables.iid)];
    const records = new Set(iids.map((iid) => within?.get(iid)?.gid));
    const pages = asked.asks(variables);
    const slow = slowConnections.find(
      ({ record, connection, timesOutOver: largest }) =>
        records.has(record) && pages.some(([asking, page]) => asking === connection && page > largest),
    );

    return slow && TIMED_OUT(`${asked.of}.${slow.connection}`);
  };

  const subjectProfile = () => ({
    id: THE_SUBJECT_ID,
    username: world.username,
    name: 'A Test User',
    avatarUrl: `${world.instanceUrl}/uploads/avatar.png`,
    webUrl: `${world.instanceUrl}/${world.username}`,
    createdAt: `${world.year - 3}-01-01T00:00:00Z`,
    bio: '',
  });

  const groupRef = (group: WorldGroup) => ({
    id: group.gid,
    fullPath: group.fullPath,
    visibility: group.visibility,
  });

  const projectRef = (project: WorldProject) => ({
    id: project.gid,
    name: project.name,
    fullPath: project.fullPath,
    visibility: project.visibility,
    group: groupRef(project.group),
  });

  const projectVerdict = (project: WorldProject) => ({
    id: project.gid,
    fullPath: project.fullPath,
    visibility: project.visibility,
    group: { fullPath: project.group.fullPath },
  });

  const projectRecord = (project: WorldProject) => ({
    id: project.gid,
    name: project.name,
    description: '',
    visibility: project.visibility,
    webUrl: `${world.instanceUrl}/${project.fullPath}`,
    fullPath: project.fullPath,
    group: groupRef(project.group),
  });

  const groupDetails = (group: WorldGroup) => ({
    id: group.id,
    full_path: group.fullPath,
    visibility: group.visibility,
    parent_id: null,
    share_with_group_lock: group.shareWithGroupLock ?? false,
    ip_restriction_ranges: group.ipRestrictionRanges ?? null,
  });

  const projectDetails = (project: WorldProject) => ({
    id: project.id,
    name: project.name,
    path_with_namespace: project.fullPath,
    visibility: project.visibility,
    avatar_url: null,
    issues_access_level: project.features?.issues ?? 'enabled',
    repository_access_level: project.features?.repository ?? 'enabled',
    merge_requests_access_level: project.features?.merge_requests ?? 'enabled',
  });

  const mergeRequestNode = (mergeRequest: WorldMergeRequest) => ({
    id: mergeRequest.gid,
    iid: mergeRequest.iid,
    title: mergeRequest.title,
    webUrl: `${world.instanceUrl}/${mergeRequest.project.fullPath}/-/merge_requests/${mergeRequest.iid}`,
    createdAt: mergeRequest.createdAt,
    mergedAt: mergeRequest.mergedAt,
    commitCount: mergeRequest.commitAuthors.length,
    diffStats: mergeRequest.diffStats,
    project: projectRef(mergeRequest.project),
    author: { username: mergeRequest.author },
    reviewers: withinBound(mergeRequest.reviewers.map((username) => ({ username }))),
  });

  const issueNode = (issue: WorldIssue) => ({
    id: issue.gid,
    iid: issue.iid,
    title: issue.title,
    webUrl: `${world.instanceUrl}/${issue.project.fullPath}/-/issues/${issue.iid}`,
    createdAt: issue.createdAt,
    closedAt: issue.closedAt,
    state: issue.state,
    confidential: issue.confidential,
    projectId: String(issue.project.id),
    milestone: issue.milestone === null ? null : { title: issue.milestone },
    author: { username: issue.author },
    assignees: withinBound(issue.assignees.map((username) => ({ username }))),
    weight: issue.weight,
    labels: withinBound(issue.labels.map((title) => ({ title }))),
  });

  // GitLab answers `ancestors` from the root down: `EpicAncestorsResolver#find_epics` reverses them.
  const ancestorsOf = (epic: WorldEpic): WorldEpic[] => (epic.parent ? [...ancestorsOf(epic.parent), epic.parent] : []);

  const epicRecord = (epic: WorldEpic) => ({
    id: epic.gid,
    iid: epic.iid,
    createdAt: epic.createdAt,
    closedAt: null,
    author: { username: epic.author },
    state: 'opened',
    title: epic.title,
    webUrl: `${world.instanceUrl}/groups/${epic.group.fullPath}/-/epics/${epic.iid}`,
    confidential: epic.confidential ?? false,
    participants: withinBound(epic.participants.map((username) => ({ username }))),
    labels: withinBound([]),
    ancestors: withinBound(
      ancestorsOf(epic).map((ancestor) => ({
        id: ancestor.gid,
        webUrl: `${world.instanceUrl}/groups/${ancestor.group.fullPath}/-/epics/${ancestor.iid}`,
        title: ancestor.title,
      })),
    ),
    group: groupRef(epic.group),
  });

  const epicIssueNodes = (epic: WorldEpic) =>
    world.issues
      .filter((issue) => issue.epic?.gid === epic.gid)
      .map((issue) => ({
        id: issue.gid,
        iid: issue.iid,
        name: issue.title,
        confidential: issue.confidential,
        projectId: String(issue.project.id),
      }));

  const epicDetails = (epic: WorldEpic) => ({
    id: epic.gid,
    iid: epic.iid,
    title: epic.title,
    confidential: epic.confidential ?? false,
    webUrl: `${world.instanceUrl}/groups/${epic.group.fullPath}/-/epics/${epic.iid}`,
    state: 'opened',
    author: { username: epic.author },
    group: groupRef(epic.group),
    issues: pageFrom(epicIssueNodes(epic), undefined),
  });

  const epicHierarchyNode = (epic: WorldEpic) => ({
    ...epicDetails(epic),
    ancestors: withinBound(ancestorsOf(epic).map(epicDetails)),
  });

  const noteNodes = (authors: readonly string[]) =>
    authors.map((username) => ({ internal: false, author: { username } }));

  const commitNodes = (mergeRequest: WorldMergeRequest) =>
    mergeRequest.commitAuthors.map((username) => ({ author: { username } }));

  const pipelineNodes = (mergeRequest: WorldMergeRequest) =>
    mergeRequest.pipelines.map(({ duration, status, totalJobs, failedJobsCount }) => ({
      duration,
      status,
      totalJobs,
      failedJobsCount,
    }));

  const linksOf = (issue: WorldIssue | undefined) =>
    (issue?.links ?? [])
      .map((gid, index) => ({ linked: held.issuesByGid.get(gid), index }))
      .filter((link): link is { linked: WorldIssue; index: number } => link.linked !== undefined)
      .map(({ linked, index }) => ({ id: Number(gidTail(linked.gid)), ...linkKind(index + Number(linked.iid)) }));

  const relatedMergeRequestNodes = (issue: WorldIssue) =>
    issue.relatedMergeRequests
      .map((gid) => held.mergeRequestsByGid.get(gid))
      .filter((found): found is WorldMergeRequest => found !== undefined)
      .map((found) => ({
        id: found.gid,
        title: found.title,
        webUrl: `${world.instanceUrl}/${found.project.fullPath}/-/merge_requests/${found.iid}`,
        project: projectVerdict(found.project),
      }));

  const gql = <T>(document: string, variables: Record<string, unknown>): Promise<T> => {
    const name = operationOf(document);

    const refused = calledTooOften(document, variables);
    if (refused) {
      return Promise.reject(refused);
    }

    const tooSlow = batchTimedOut(document, variables, timesOutOver) ?? connectionTimedOut(name, variables);
    if (tooSlow) {
      return Promise.reject(tooSlow);
    }

    const path = (variables.fullPath ?? variables.projectFullPath ?? variables.groupPath) as string | undefined;
    const ids = (variables.ids ?? variables.gid) as string[] | undefined;
    const nulled = nullRoots.includes(name);
    const after = variables.after;
    const project = path === undefined ? undefined : held.projectsByPath.get(path);
    const withheld = nulled || isUnreachable(path);

    const mergeRequest = (): WorldMergeRequest | undefined =>
      held.mergeRequestsIn.get(path ?? '')?.get(String(variables.iid ?? ''));
    const epic = (): WorldEpic | undefined =>
      held.epicsIn.get(path ?? '')?.get(String(variables.iid ?? variables.epicIid ?? ''));
    const ofVariant = (variant: WorldMergeRequest['variant']) =>
      pageFrom(world.mergeRequests.filter((candidate) => candidate.variant === variant).map(mergeRequestNode), after);

    const answer = (): unknown => {
      switch (name) {
        case 'UserProfile':
          return { user: subjectProfile() };
        case 'ProbeIssueWeight':
        case 'ProbeIssueEpic':
        case 'ProbeIssueBlocking':
        case 'ProbeIssueLinkedWorkItems':
        case 'ProbeGroupEpic':
          return {};
        case 'getUserGroups':
          return {
            user: {
              groupMemberships: pageFrom(
                world.memberships.map((group, index) => ({
                  id: `gid://gitlab/GroupMember/${index + 1}`,
                  group: { id: group.gid, fullPath: group.fullPath, visibility: group.visibility },
                })),
                after,
              ),
            },
          };
        case 'EpicsAsAuthor':
          if (withheld) {
            return { group: null };
          }
          return {
            group: {
              epics: pageFrom(
                [...(held.epicsIn.get(path ?? '')?.values() ?? [])]
                  .filter((candidate) => candidate.author === world.username)
                  .map(({ gid, iid, title }) => ({ id: gid, iid, title })),
                after,
              ),
            },
          };
        case 'EpicsAsWorkItemAssignee':
          if (withheld) {
            return { group: null };
          }
          return {
            group: {
              workItems: pageFrom(
                [...(held.epicsIn.get(path ?? '')?.values() ?? [])]
                  .filter((candidate) => candidate.author !== world.username)
                  .map(({ gid, iid, title }) => ({ id: gid, iid, title })),
                after,
              ),
            },
          };
        case 'EpicInfo': {
          const found = epic();
          return withheld || !found ? { group: null } : { group: { epic: epicRecord(found) } };
        }
        case 'EpicNotes': {
          const found = epic();
          if (withheld || !found) {
            return { group: null };
          }
          return { group: { epic: { notes: pageFrom(noteNodes(found.noteAuthors), after) } } };
        }
        case 'IssuesAsAuthor':
          return {
            issues: pageFrom(world.issues.filter((issue) => issue.variant === 'Authored').map(issueNode), after),
          };
        case 'IssuesAsAssignee':
          return {
            issues: pageFrom(world.issues.filter((issue) => issue.variant === 'Assigned').map(issueNode), after),
          };
        case 'IssueNotes': {
          if (withheld || !project) {
            return { project: null };
          }
          const asked = new Set((variables.iids as string[] | undefined) ?? []);
          return {
            project: {
              issues: withinBound(
                [...(held.issuesIn.get(project.fullPath)?.values() ?? [])]
                  .filter((issue) => asked.has(issue.iid))
                  .map((issue) => ({
                    iid: issue.iid,
                    notes: pageFrom(noteNodes(issue.noteAuthors), undefined),
                  })),
              ),
            },
          };
        }
        case 'IssueComments': {
          const issue = held.issuesIn.get(path ?? '')?.get(String(variables.iid ?? ''));
          if (withheld || !issue) {
            return { project: null };
          }
          return { project: { issue: { notes: pageFrom(noteNodes(issue.noteAuthors), after, variables.first) } } };
        }
        // `projects(ids:)` filters an unreadable project out of the connection rather than nulling it.
        case 'ProjectDetails':
        case 'projectDetailsGid':
          return {
            projects: withinBound(
              (ids ?? [])
                .filter((id) => !nulled && !isUnreachable(id))
                .map((id) => held.projectsById.get(gidTail(id)))
                .filter((found): found is WorldProject => found !== undefined)
                .map(projectRecord),
            ),
          };
        case 'projectDetails':
          return withheld || !project ? { project: null } : { project: projectRecord(project) };
        case 'AuthoredMergeRequests':
          return { user: { authoredMergeRequests: ofVariant('Authored') } };
        case 'ReviewedMergeRequests':
          return { user: { reviewRequestedMergeRequests: ofVariant('Reviewed') } };
        case 'AssignedMergeRequests':
          return { user: { assignedMergeRequests: ofVariant('Assigned') } };
        // A connection the query did not select is left off rather than nulled, which is what `@include` does.
        case 'GetMRActivity': {
          if (withheld || !project) {
            return { project: null };
          }
          const asked = new Set((variables.iids as string[] | undefined) ?? []);
          return {
            project: {
              mergeRequests: boundedTo(
                MERGE_REQUEST_BATCH,
                [...(held.mergeRequestsIn.get(project.fullPath)?.values() ?? [])]
                  .filter((candidate) => asked.has(candidate.iid))
                  .map((candidate) => ({
                    iid: candidate.iid,
                    ...(variables.withNotes === true && {
                      notes: pageFrom(noteNodes(candidate.noteAuthors), undefined),
                    }),
                    ...(variables.withCommits === true && { commits: pageFrom(commitNodes(candidate), undefined) }),
                    pipelines: pageFrom(pipelineNodes(candidate), undefined),
                  })),
              ),
            },
          };
        }
        case 'MRComments': {
          const found = mergeRequest();
          return withheld || !found
            ? { project: null }
            : { project: { mergeRequest: { notes: pageFrom(noteNodes(found.noteAuthors), after, variables.first) } } };
        }
        case 'MRCommits': {
          const found = mergeRequest();
          return withheld || !found
            ? { project: null }
            : { project: { mergeRequest: { commits: pageFrom(commitNodes(found), after, variables.first) } } };
        }
        case 'MRPipelines': {
          const found = mergeRequest();
          return withheld || !found
            ? { project: null }
            : { project: { mergeRequest: { pipelines: pageFrom(pipelineNodes(found), after, variables.first) } } };
        }
        case 'GetMRDetails': {
          if (withheld || !project) {
            return { project: null };
          }
          const asked = new Set((variables.iids as string[] | undefined) ?? []);
          return {
            project: {
              mergeRequests: withinBound(
                [...(held.mergeRequestsIn.get(project.fullPath)?.values() ?? [])]
                  .filter((candidate) => asked.has(candidate.iid))
                  .map((candidate) => ({
                    iid: candidate.iid,
                    labels: withinBound(candidate.labels.map((title) => ({ title }))),
                    milestone: candidate.milestone === null ? undefined : { title: candidate.milestone },
                  })),
              ),
            },
          };
        }
        case 'projectIssueEpic': {
          if (withheld || !project) {
            return { project: null };
          }
          const asked = new Set((variables.iids as string[] | undefined) ?? []);
          return {
            project: {
              ...projectRecord(project),
              issues: withinBound(
                [...(held.issuesIn.get(project.fullPath)?.values() ?? [])]
                  .filter((issue) => asked.has(issue.iid))
                  .map((issue) => ({
                    confidential: issue.confidential,
                    id: issue.gid,
                    iid: issue.iid,
                    title: issue.title,
                    webUrl: `${world.instanceUrl}/${issue.project.fullPath}/-/issues/${issue.iid}`,
                    epic:
                      issue.epic === undefined
                        ? undefined
                        : {
                            id: issue.epic.gid,
                            iid: issue.epic.iid,
                            title: issue.epic.title,
                            webUrl: `${world.instanceUrl}/groups/${issue.epic.group.fullPath}/-/epics/${issue.epic.iid}`,
                            group: groupRef(issue.epic.group),
                          },
                  })),
              ),
            },
          };
        }
        case 'IssueLinkedWorkItems': {
          if (withheld || !project) {
            return { project: null };
          }
          const asked = new Set((variables.iids as string[] | undefined) ?? []);
          return {
            project: {
              issues: withinBound(
                [...(held.issuesIn.get(project.fullPath)?.values() ?? [])]
                  .filter((issue) => asked.has(issue.iid))
                  .map((issue) => ({
                    id: issue.gid,
                    linkedWorkItems: boundedTo(
                      CONNECTION_PAGE,
                      granularToken
                        ? linksOf(issue).map(() => null)
                        : linksOf(issue).map((link) => ({
                            linkType: link.link_type,
                            // A work item id is the issue id, so the graph draws the same edge off either route.
                            workItem: {
                              id: `gid://gitlab/WorkItem/${link.id}`,
                              workItemType: { name: workItemTypeName(link.issue_type) },
                            },
                          })),
                    ),
                  })),
              ),
            },
          };
        }
        case 'EpicHierarchy': {
          const found = epic();
          return withheld || !found ? { group: null } : { group: { epic: epicHierarchyNode(found) } };
        }
        case 'EpicIssues': {
          const found = epic();
          return withheld || !found
            ? { group: null }
            : { group: { epic: { issues: pageFrom(epicIssueNodes(found), after) } } };
        }
        case 'IssueToMRs': {
          if (withheld || !project) {
            return { project: null };
          }
          const issue = held.issuesIn.get(project.fullPath)?.get(String(variables.iid ?? ''));
          if (!issue) {
            return { project: { issue: null } };
          }
          return {
            project: {
              issue: {
                id: issue.gid,
                iid: issue.iid,
                title: issue.title,
                webUrl: `${world.instanceUrl}/${issue.project.fullPath}/-/issues/${issue.iid}`,
                confidential: issue.confidential,
                relatedMergeRequests: pageFrom(relatedMergeRequestNodes(issue), after),
              },
            },
          };
        }
        case 'PublishCheckIssues': {
          if (withheld || !project) {
            return { project: null };
          }
          const asked = new Set((variables.iids as string[] | undefined) ?? []);
          return {
            project: {
              id: project.gid,
              issues: withinBound(
                [...(held.issuesIn.get(project.fullPath)?.values() ?? [])]
                  .filter((issue) => asked.has(issue.iid))
                  .map((issue) => ({
                    iid: issue.iid,
                    confidential: issue.confidential,
                    author: { username: issue.author },
                    assignees: withinBound(issue.assignees.map((username) => ({ username }))),
                  })),
              ),
            },
          };
        }
        case 'PublishCheckMergeRequests': {
          if (withheld || !project) {
            return { project: null };
          }
          const asked = new Set((variables.iids as string[] | undefined) ?? []);
          return {
            project: {
              id: project.gid,
              mergeRequests: withinBound(
                [...(held.mergeRequestsIn.get(project.fullPath)?.values() ?? [])]
                  .filter((candidate) => asked.has(candidate.iid))
                  .map((candidate) => ({
                    iid: candidate.iid,
                    author: { username: candidate.author },
                    reviewers: withinBound(candidate.reviewers.map((username) => ({ username }))),
                  })),
              ),
            },
          };
        }
        case 'PublishCheckEpics': {
          const group = path === undefined ? undefined : held.groupsByPath.get(path);
          if (withheld || !group) {
            return { group: null };
          }
          const alone = (iid: unknown) => {
            const found = held.epicsIn.get(group.fullPath)?.get(String(iid));
            return found === undefined
              ? null
              : {
                  iid: found.iid,
                  confidential: found.confidential ?? false,
                  author: { username: found.author },
                  participants: withinBound(found.participants.map((username) => ({ username }))),
                };
          };
          return {
            group: {
              id: group.gid,
              ...Object.fromEntries(
                [...document.matchAll(/(\w+): epic\(iid: \$(\w+)\)/g)].map(([, alias, asked]) => [
                  alias,
                  alone(variables[asked]),
                ]),
              ),
            },
          };
        }
        case 'Users':
          return {
            users: withinBound(
              (variables.usernames as string[]).map((username) => ({
                username,
                bio: null,
                avatarUrl: null,
                createdAt: `${world.year - 3}-01-01T00:00:00Z`,
                groupCount: 1,
                jobTitle: null,
                organization: null,
                starredProjects: pageFrom(
                  (held.starredBy.get(username) ?? []).map((starred) => ({
                    id: starred.gid,
                    name: starred.name,
                    fullPath: starred.fullPath,
                    visibility: starred.visibility,
                    group: groupRef(starred.group),
                  })),
                  after,
                ),
              })),
            ),
          };
        default:
          throw new Error(`The GitLab double has no answer for ${name}`);
      }
    };

    return Promise.resolve(answer() as T);
  };

  const rest = <T>(url: string, _signal: AbortSignal, auth: TokenAuth): Promise<T> => {
    const { pathname } = new URL(url);
    // Decoded one segment at a time: a project path is one encoded segment, and decoding the whole makes it two.
    const segments = (pathname.split('/api/v4/')[1] ?? '').split('/').map((segment) => decodeURIComponent(segment));
    const [collection, ref, ...rest] = segments;
    const route = requestLabel({ rest: url });

    if (refusedRoutes.some((refused) => route === `REST ${refused}`) || isUnreachable(ref)) {
      return Promise.reject(REFUSED(route));
    }

    if (pathname.endsWith('/user') || pathname.endsWith(`/users/${gidTail(THE_SUBJECT_ID)}`)) {
      const { id, avatarUrl, webUrl, createdAt, ...named } = subjectProfile();

      return Promise.resolve({
        ...named,
        id: Number(gidTail(id)),
        avatar_url: avatarUrl,
        web_url: webUrl,
        created_at: createdAt,
      } as T);
    }
    if (pathname.endsWith('/personal_access_tokens/self')) {
      return oauthToken
        ? Promise.reject(NOT_A_PERSONAL_ACCESS_TOKEN)
        : Promise.resolve({ granular: granularToken } as T);
    }
    if (pathname.endsWith('/oauth/token/info')) {
      // Doorkeeper reads the token out of a bearer header, so a request carrying it elsewhere has none.
      return oauthToken && auth === 'bearer'
        ? Promise.resolve(OAUTH_TOKEN_INFO as T)
        : Promise.reject(NOT_AN_OAUTH_TOKEN);
    }
    if (collection === 'groups') {
      const group = held.groupsByPath.get(ref) ?? held.groupsById.get(ref);
      return group === undefined
        ? Promise.reject(NO_SUCH_THING(`group ${ref}`))
        : Promise.resolve(groupDetails(group) as T);
    }

    const project = held.projectsByPath.get(ref) ?? held.projectsById.get(ref);

    if (rest.includes('related_issues')) {
      const mergeRequest =
        project === undefined ? undefined : held.mergeRequestsIn.get(project.fullPath)?.get(rest[1] ?? '');
      return Promise.resolve(
        (mergeRequest?.relatedIssues ?? [])
          .map((gid) => held.issuesByGid.get(gid))
          .filter((issue): issue is WorldIssue => issue !== undefined)
          .map((issue) => ({
            id: Number(gidTail(issue.gid)),
            iid: Number(issue.iid),
            project_id: issue.project.id,
            confidential: issue.confidential,
          })) as T,
      );
    }
    if (rest.includes('links')) {
      const issue = project === undefined ? undefined : held.issuesIn.get(project.fullPath)?.get(rest[1] ?? '');
      return Promise.resolve(linksOf(issue) as T);
    }
    if (collection === 'projects') {
      return project === undefined
        ? Promise.reject(NO_SUCH_THING(`project ${ref}`))
        : Promise.resolve(projectDetails(project) as T);
    }

    throw new Error(`The GitLab double has no answer for ${pathname}`);
  };

  let asked = 0;
  let limited = 0;
  const unlessLimited = async <T>(answer: () => Promise<T>): Promise<T> => {
    asked += 1;
    if (rateLimited === undefined || asked % rateLimited.every !== 0 || limited >= rateLimited.times) return answer();
    limited += 1;
    const headers = rateLimited.headers(Date.now());

    throw await requestFailure({ rest: new Response('Retry later\n', { status: 429, statusText: 'Too Many Requests', headers }) }); // biome-ignore format: one response a line
  };

  return {
    gql: (document, variables) => unlessLimited(() => gql(document, variables)),
    rest: (url, signal, auth) => unlessLimited(() => rest(url, signal, auth)),
  };
};

export const NOTHING_FOREIGN_IS_READABLE: DoubleOptions = {
  unreachable: [
    `project:${WORLD.closedProject.fullPath}`,
    `project:${WORLD.closedProject.id}`,
    `group:${WORLD.closedGroup.fullPath}`,
    `group:${WORLD.closedGroup.id}`,
  ],
};

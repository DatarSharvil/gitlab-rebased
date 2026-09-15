import { analyzeDocument } from 'graphql-request';
import { CONNECTION_PAGE, type GitLabTransport } from '../client';
import { MERGE_REQUEST_BATCH } from '../merge_request/merge_request_fetch';
import { ApiRequestError, requestLabel } from '../request_failure';
import { boundedTo, pageFrom, withinBound } from './connections';
import type { World, WorldEpic, WorldGroup, WorldIssue, WorldMergeRequest, WorldProject } from './world';
import { WORLD } from './world';

export interface DoubleOptions {
  /**
   * Projects and groups this token may not read, as `project:<path|id>` / `group:<path|id>`. Both
   * spellings of one object have to be listed, because the code addresses it both ways.
   */
  unreachable?: string[];
  /** Operations whose root resolves `null` whatever it was asked for, by operation name. */
  nullRoots?: string[];
  /** REST routes that refuse whatever they were asked for, as `requestLabel()` names them. */
  refusedRoutes?: string[];
  /**
   * The class of token the run holds, which decides two things no refusal option can stand in for:
   * what `/personal_access_tokens/self` answers, and that `LinkedWorkItemType` resolves node by
   * node to `null` for a granular one — silently, with no error anywhere, which is why it belongs
   * here rather than in `refusedRoutes`. `network_graph/queries/linked_issues.ts` says why it does.
   */
  granularToken?: boolean;
}

const REFUSED = (route: string): ApiRequestError =>
  new ApiRequestError(`403 Forbidden — insufficient_granular_scope [insufficient_granular_scope] (${route})`, {
    status: 403,
  });

/**
 * Asked for something the world does not hold, which is a run that has learned to ask for it since
 * — never a refusal. `501` says so: the one 5xx the client does not send again, and not one
 * `unreachableStatus` reads, so this can never pass for a project the token may not see.
 */
const NO_SUCH_THING = (what: string): ApiRequestError =>
  new ApiRequestError(`The GitLab double has no ${what} in the world it answers for.`, { status: 501 });

const gidTail = (value: string): string => value.split('/').pop() ?? value;

/**
 * The operation a document is, read once per document rather than once per request. A calibrated
 * run asks for thousands, off a few dozen documents, and parsing each one again on the way past is
 * the double reporting its own cost as the gather's.
 */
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

/**
 * The fields GitLab resolves a fixed number of times per document, and how many records one
 * document may therefore ask about. A call past the limit is not an error the document is refused
 * over: the first is answered, every one after it comes back `null` beside an error, and a client
 * that reads through errors publishes the first record's answer as though it were everybody's.
 *
 * Kept per type and field rather than per field name, because the name alone does not carry it —
 * `Issue.linkedWorkItems` answers for a hundred issues at a time (#151) while
 * `MergeRequest.linkedWorkItems` answers for one (#157).
 *
 * It appears nowhere in the schema, so each entry is a measurement against a real instance rather
 * than something introspection can be asked for, and it is here because a double that answers what
 * an instance refuses is one a batching change goes green against and every fork rejects (#161).
 */
const CALLS_PER_DOCUMENT: readonly {
  readonly field: string;
  readonly records: (variables: Record<string, unknown>) => number;
  readonly refusal: string;
}[] = [
  // prettier-ignore
  {
    // `Issue.relatedMergeRequests`, checked against gitlab.com/api/graphql on 2026-09-15. The
    // records one document asks about are the iids it names, whether it names them on a connection
    // or one at a time.
    field: 'relatedMergeRequests',
    records: (variables) => ((variables.iids as string[] | undefined) ?? [variables.iid]).length,
    refusal: '"relatedMergeRequests" field can be requested only for 1 Issue(s) at a time.',
  },
];

/**
 * Refused the way the instance refuses it: a 200 carrying one error per call past the first, which
 * is what the client turns into a failure. Not a status — a request that asks about a hundred
 * records is answered for one of them and refused ninety-nine times in the same body.
 */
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

/**
 * 294 of the 353 links one run read were between two issues and of the type the graph draws; the
 * rest were a blocking link, or pointed at an epic, a task or an objective. Reproduced because the
 * filter that drops them is the reason this field was empty for two seasons, and a world whose
 * links all pass it cannot tell a filter that works from one that matches everything.
 */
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

/** What a project or a group holds, by the iid the query names one of them by. */
const byIid = <T>(records: readonly T[], within: (record: T) => string, iid: (record: T) => string) => {
  const held = new Map<string, Map<string, T>>();
  for (const record of records) {
    const inside = held.get(within(record)) ?? new Map<string, T>();
    inside.set(iid(record), record);
    held.set(within(record), inside);
  }
  return held;
};

/** Everything the double is asked for by one key or another, indexed the ways the code addresses it. */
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

  // The subject among them: the run reaches its own profile through the same query, and a map of
  // the collaborators alone answers for it with nothing.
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

export const gitlabDouble = (
  { unreachable = [], nullRoots = [], refusedRoutes = [], granularToken = false }: DoubleOptions = {},
  world: World = WORLD,
): GitLabTransport => {
  const unreachableRefs = new Set(unreachable.map((entry) => entry.split(':').slice(1).join(':')));
  const isUnreachable = (ref: string | undefined): boolean =>
    ref !== undefined && (unreachableRefs.has(ref) || unreachableRefs.has(gidTail(ref)));

  const held = indexed(world);

  /* The shapes the queries select a group and a project in. Four of them, and no more, because a
     double that answered with a field nothing asked for is one a processor could read it from. */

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

  /** The narrowest of them: what the graph reads off a merge request an issue names. */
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
    share_with_group_lock: false,
    ip_restriction_ranges: null,
  });

  const projectDetails = (project: WorldProject) => ({
    id: project.id,
    name: project.name,
    path_with_namespace: project.fullPath,
    visibility: project.visibility,
    avatar_url: null,
    issues_access_level: 'enabled',
    repository_access_level: 'enabled',
    merge_requests_access_level: 'enabled',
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

  const epicRecord = (epic: WorldEpic) => ({
    id: epic.gid,
    iid: epic.iid,
    createdAt: epic.createdAt,
    updatedAt: epic.createdAt,
    closedAt: null,
    author: { username: epic.author },
    state: 'opened',
    title: epic.title,
    webUrl: `${world.instanceUrl}/groups/${epic.group.fullPath}/-/epics/${epic.iid}`,
    confidential: false,
    participants: withinBound(epic.participants.map((username) => ({ username }))),
    labels: withinBound([]),
    ancestors: withinBound([]),
    group: groupRef(epic.group),
  });

  /** What the world puts under an epic, in the shape `EpicIssue` selects — a `name`, not a title. */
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

  const epicHierarchyNode = (epic: WorldEpic) => ({
    id: epic.gid,
    iid: epic.iid,
    title: epic.title,
    confidential: false,
    webUrl: `${world.instanceUrl}/groups/${epic.group.fullPath}/-/epics/${epic.iid}`,
    state: 'opened',
    author: { username: epic.author },
    group: groupRef(epic.group),
    // The hierarchy query carries no cursor — it holds an epic and every ancestor of it, and one
    // document has one — so this is always the first page, and the walk goes on through EpicIssues.
    issues: pageFrom(epicIssueNodes(epic), undefined),
    ancestors: withinBound([]),
  });

  const noteNodes = (authors: readonly string[]) =>
    authors.map((username) => ({ internal: false, author: { username, name: username } }));

  /* The other two connections of a merge request's activity, in the shape the batch and the
     continuation that walks one of them on both select. */

  const commitNodes = (mergeRequest: WorldMergeRequest) =>
    mergeRequest.commitAuthors.map((username) => ({ author: { username } }));

  const pipelineNodes = (mergeRequest: WorldMergeRequest) =>
    mergeRequest.pipelines.map(({ duration, status, totalJobs, failedJobsCount }) => ({
      duration,
      status,
      totalJobs,
      failedJobsCount,
    }));

  /**
   * The links one issue answers with, in the shape the REST route hands them back. Both routes are
   * served from this: the graph reads one or the other depending on what the run's token can
   * answer, and a double that gave them different edges would let a change pass on one and break
   * the other.
   *
   * The kind is the issue's own, offset by where the link sits, so one issue's links are not all
   * of a kind and two issues do not carry the same run of them.
   */
  const linksOf = (issue: WorldIssue | undefined) =>
    (issue?.links ?? [])
      .map((gid) => held.issuesByGid.get(gid))
      .filter((linked): linked is WorldIssue => linked !== undefined)
      .map((linked, index) => ({ id: Number(gidTail(linked.gid)), ...linkKind(index + Number(linked.iid)) }));

  /**
   * The merge requests one issue names, in the shape the fragment selects them with — served from
   * here for the same reason the links are: a walk whose later pages came back in a different shape
   * is one no test could tell from a short one.
   */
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

    const path = (variables.fullPath ?? variables.projectFullPath ?? variables.groupPath) as string | undefined;
    const ids = (variables.ids ?? variables.gid) as string[] | undefined;
    const nulled = nullRoots.includes(name);
    const after = variables.after;
    const project = path === undefined ? undefined : held.projectsByPath.get(path);
    /** Whichever of the three roots this operation has, when the token cannot reach what it named. */
    const withheld = nulled || isUnreachable(path);

    const mergeRequest = (): WorldMergeRequest | undefined =>
      held.mergeRequestsIn.get(path ?? '')?.get(String(variables.iid ?? ''));
    // `iid` from the epic processor's two queries and `epicIid` from the graph's: one object,
    // addressed under two names, and reading only the first left every hierarchy query answered
    // with no epic at all.
    const epic = (): WorldEpic | undefined =>
      held.epicsIn.get(path ?? '')?.get(String(variables.iid ?? variables.epicIid ?? ''));
    const ofVariant = (variant: WorldMergeRequest['variant']) =>
      pageFrom(world.mergeRequests.filter((candidate) => candidate.variant === variant).map(mergeRequestNode), after);

    const answer = (): unknown => {
      switch (name) {
        case 'UserProfile':
          return {
            user: {
              username: world.username,
              name: 'A Test User',
              avatarUrl: `${world.instanceUrl}/uploads/avatar.png`,
              webUrl: `${world.instanceUrl}/${world.username}`,
              createdAt: `${world.year - 3}-01-01T00:00:00Z`,
              bio: '',
            },
          };
        // Every field probe resolves, so the run asks for everything an EE instance carries.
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
                    // The first page, whatever the batch asked for: the cursor of this query
                    // belongs to the outer connection, and the continuation carries its own.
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
          return { project: { issue: { notes: pageFrom(noteNodes(issue.noteAuthors), after) } } };
        }
        // `projects(ids:)` filters an unreadable project out of the connection rather than
        // nulling it, which is a third arrival of the same disposition.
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
        // Three connections per record, a batch of records at a time, and the first page of each:
        // the batch carries no cursor, so `after` is nothing here and the continuations below are
        // where a record that overflowed a page is asked again. A connection the query did not
        // select is left off the answer rather than nulled, which is what the `@include` directive
        // does and what tells a narrower selection from an empty one.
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
                    ...(variables.withNotes === true && { notes: pageFrom(noteNodes(candidate.noteAuthors), undefined) }), // prettier-ignore
                    ...(variables.withCommits === true && { commits: pageFrom(commitNodes(candidate), undefined) }),
                    ...(variables.withPipelines === true && { pipelines: pageFrom(pipelineNodes(candidate), undefined) }), // prettier-ignore
                  })),
              ),
            },
          };
        }
        case 'MRComments': {
          const found = mergeRequest();
          return withheld || !found ? { project: null } : { project: { mergeRequest: { notes: pageFrom(noteNodes(found.noteAuthors), after) } } }; // prettier-ignore
        }
        case 'MRCommits': {
          const found = mergeRequest();
          return withheld || !found ? { project: null } : { project: { mergeRequest: { commits: pageFrom(commitNodes(found), after) } } }; // prettier-ignore
        }
        case 'MRPipelines': {
          const found = mergeRequest();
          return withheld || !found ? { project: null } : { project: { mergeRequest: { pipelines: pageFrom(pipelineNodes(found), after) } } }; // prettier-ignore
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
                    labels: withinBound(candidate.labels.map((title) => ({ title, color: '#428bca' }))),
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
                            // A work item id is the issue id, which is what lets the graph draw
                            // the same edge off either route without rewriting one id space into
                            // the other.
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
          return withheld || !found ? { group: null } : { group: { epic: { issues: pageFrom(epicIssueNodes(found), after) } } }; // prettier-ignore
        }
        // The same document for the first page and for the walk on past it, which is what the one
        // issue this field may be asked about at a time leaves as the only shape.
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

  const rest = <T>(url: string): Promise<T> => {
    const { pathname } = new URL(url);
    // Segment by segment, and decoded one segment at a time: a project path arrives as a single
    // encoded segment, and decoding the whole path first turns it back into two.
    const segments = (pathname.split('/api/v4/')[1] ?? '').split('/').map((segment) => decodeURIComponent(segment));
    const [collection, ref, ...rest] = segments;
    // The production matcher, so a route named here is a route the client can actually build.
    const route = requestLabel({ rest: url });

    if (refusedRoutes.some((refused) => route === `REST ${refused}`) || isUnreachable(ref)) {
      return Promise.reject(REFUSED(route));
    }

    if (pathname.endsWith('/user')) {
      return Promise.resolve({ username: world.username } as T);
    }
    if (pathname.endsWith('/personal_access_tokens/self')) {
      // Legacy unless the caller says otherwise, so nothing is withheld for the token's class.
      return Promise.resolve({ granular: granularToken } as T);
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

  return { gql, rest };
};

/** Everything the subject is not a member of, in both spellings the code addresses it by. */
export const NOTHING_FOREIGN_IS_READABLE: DoubleOptions = {
  unreachable: [
    `project:${WORLD.closedProject.fullPath}`,
    `project:${WORLD.closedProject.id}`,
    `group:${WORLD.closedGroup.fullPath}`,
    `group:${WORLD.closedGroup.id}`,
  ],
};

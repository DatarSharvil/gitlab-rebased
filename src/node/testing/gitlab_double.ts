import { analyzeDocument } from 'graphql-request';
import type { GitLabTransport } from '../client';
import { ApiRequestError, requestLabel } from '../request_failure';
import { onePage } from './connections';

/**
 * A GitLab answering for a two-project world: one the subject belongs to, and one it does not.
 *
 * Reachability is a property of the **object**, not of the route, because that is how it was
 * measured: an internal project outside your memberships refuses all five REST routes with `403`
 * *and* resolves `null` in GraphQL under a clean `200`. A double that refuses only one of the two
 * would let either half of a guard pass on its own.
 */
export const WORLD = {
  instanceUrl: 'https://gitlab.example.com',
  username: 'test-user',
  year: 2026,
  openGroup: { id: 2, gid: 'gid://gitlab/Group/2', fullPath: 'open-group' },
  openProject: {
    id: 1,
    gid: 'gid://gitlab/Project/1',
    fullPath: 'open-group/open-project',
    name: 'Open Project',
  },
  closedGroup: { id: 4, gid: 'gid://gitlab/Group/4', fullPath: 'closed-group' },
  closedProject: {
    id: 3,
    gid: 'gid://gitlab/Project/3',
    fullPath: 'closed-group/internal-project',
    name: 'Internal Project',
  },
  /** The subject's own merge request, and one it reviewed in a fork it cannot read. */
  openMergeRequest: { gid: 'gid://gitlab/MergeRequest/10', iid: '1' },
  closedMergeRequest: { gid: 'gid://gitlab/MergeRequest/20', iid: '2' },
  openIssue: { gid: 'gid://gitlab/Issue/500', iid: '5' },
  closedIssue: { gid: 'gid://gitlab/Issue/600', iid: '6' },
  /** Related to the open merge request, and in the project the subject cannot read. */
  foreignIssue: { gid: 'gid://gitlab/Issue/700', iid: '7' },
  epic: { gid: 'gid://gitlab/Epic/900', iid: '9' },
} as const;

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
}

const REFUSED = (route: string): ApiRequestError =>
  new ApiRequestError(`403 Forbidden — insufficient_granular_scope [insufficient_granular_scope] (${route})`, {
    status: 403,
  });

const gidTail = (value: string): string => value.split('/').pop() ?? value;

const projectRecord = (
  project: { gid: string; fullPath: string; name: string },
  group: { gid: string; fullPath: string },
) => ({
  id: project.gid,
  name: project.name,
  description: '',
  visibility: 'public' as const,
  webUrl: `${WORLD.instanceUrl}/${project.fullPath}`,
  fullPath: project.fullPath,
  group: { id: group.gid, fullPath: group.fullPath, name: group.fullPath, visibility: 'public' as const },
});

const groupDetails = (group: { id: number; fullPath: string }) => ({
  id: group.id,
  name: group.fullPath,
  full_path: group.fullPath,
  visibility: 'public',
  parent_id: null,
  share_with_group_lock: false,
  ip_restriction_ranges: null,
});

const projectDetails = (project: { id: number; fullPath: string; name: string }) => ({
  id: project.id,
  name: project.name,
  path_with_namespace: project.fullPath,
  visibility: 'public',
  avatar_url: null,
  issues_access_level: 'enabled',
  repository_access_level: 'enabled',
  merge_requests_access_level: 'enabled',
});

const mergeRequestNode = (
  mergeRequest: { gid: string; iid: string },
  project: { gid: string; fullPath: string; name: string },
  group: { gid: string; fullPath: string },
) => ({
  id: mergeRequest.gid,
  iid: mergeRequest.iid,
  title: 'An ordinary merge request title',
  webUrl: `${WORLD.instanceUrl}/${project.fullPath}/-/merge_requests/${mergeRequest.iid}`,
  createdAt: `${WORLD.year}-03-01T00:00:00Z`,
  mergedAt: `${WORLD.year}-03-02T00:00:00Z`,
  diffStats: [{ additions: 4, deletions: 1, path: 'src/node/client.ts' }],
  project: {
    name: project.name,
    visibility: 'public',
    fullPath: project.fullPath,
    id: project.gid,
    group: { fullPath: group.fullPath, id: group.gid, visibility: 'public' },
  },
  author: { username: WORLD.username },
  reviewers: { nodes: [] },
});

const issueNode = (issue: { gid: string; iid: string }, project: { id: number; fullPath: string }) => ({
  id: issue.gid,
  iid: issue.iid,
  title: 'An ordinary issue title',
  webUrl: `${WORLD.instanceUrl}/${project.fullPath}/-/issues/${issue.iid}`,
  createdAt: `${WORLD.year}-03-01T00:00:00Z`,
  closedAt: null,
  state: 'opened',
  confidential: false,
  projectId: String(project.id),
  milestone: null,
  author: { username: WORLD.username },
  assignees: { nodes: [] },
  weight: null,
  labels: { nodes: [] },
});

const epicRecord = () => ({
  id: WORLD.epic.gid,
  iid: WORLD.epic.iid,
  createdAt: `${WORLD.year}-03-01T00:00:00Z`,
  updatedAt: `${WORLD.year}-03-02T00:00:00Z`,
  closedAt: null,
  author: { username: WORLD.username },
  state: 'opened',
  title: 'An ordinary epic title',
  webUrl: `${WORLD.instanceUrl}/groups/${WORLD.openGroup.fullPath}/-/epics/${WORLD.epic.iid}`,
  confidential: false,
  participants: { nodes: [] },
  labels: { nodes: [] },
  ancestors: { nodes: [] },
  group: { id: WORLD.openGroup.gid, fullPath: WORLD.openGroup.fullPath, visibility: 'public' },
});

const epicHierarchyNode = () => ({
  id: WORLD.epic.gid,
  iid: WORLD.epic.iid,
  title: 'An ordinary epic title',
  confidential: false,
  webUrl: `${WORLD.instanceUrl}/groups/${WORLD.openGroup.fullPath}/-/epics/${WORLD.epic.iid}`,
  state: 'opened',
  author: { username: WORLD.username },
  commenters: { nodes: [] },
  group: {
    visibility: 'public',
    name: WORLD.openGroup.fullPath,
    fullPath: WORLD.openGroup.fullPath,
    id: WORLD.openGroup.gid,
  },
  issues: { nodes: [] },
  ancestors: { nodes: [] },
});

/** Which project each issue lives in, so an issue lookup refuses exactly when its project does. */
const ISSUE_PROJECT: Record<string, 'open' | 'closed'> = {
  [gidTail(WORLD.openIssue.gid)]: 'open',
  [gidTail(WORLD.closedIssue.gid)]: 'closed',
  [gidTail(WORLD.foreignIssue.gid)]: 'closed',
};

export const gitlabDouble = ({
  unreachable = [],
  nullRoots = [],
  refusedRoutes = [],
}: DoubleOptions = {}): GitLabTransport => {
  const unreachableRefs = new Set(unreachable.map((entry) => entry.split(':').slice(1).join(':')));
  const isUnreachable = (ref: string | undefined): boolean =>
    ref !== undefined && (unreachableRefs.has(ref) || unreachableRefs.has(gidTail(ref)));

  const openProject = projectRecord(WORLD.openProject, WORLD.openGroup);
  const closedProject = projectRecord(WORLD.closedProject, WORLD.closedGroup);

  const gql = <T>(document: string, variables: Record<string, unknown>): Promise<T> => {
    const { operationName } = analyzeDocument(document);
    const name = operationName ?? 'anonymous';

    const path = (variables.fullPath ?? variables.projectFullPath ?? variables.groupPath) as string | undefined;
    const ids = (variables.ids ?? variables.gid) as string[] | undefined;
    const nulled = nullRoots.includes(name);

    const answer = (): unknown => {
      switch (name) {
        case 'UserProfile':
          return {
            user: {
              username: WORLD.username,
              name: 'A Test User',
              avatarUrl: `${WORLD.instanceUrl}/uploads/avatar.png`,
              webUrl: `${WORLD.instanceUrl}/${WORLD.username}`,
              createdAt: `${WORLD.year - 3}-01-01T00:00:00Z`,
              bio: '',
            },
          };
        // Every field probe resolves, so the run asks for everything an EE instance carries.
        case 'ProbeIssueWeight':
        case 'ProbeIssueEpic':
        case 'ProbeIssueBlocking':
        case 'ProbeGroupEpic':
          return {};
        case 'getUserGroups':
          return {
            user: {
              groupMemberships: onePage([
                {
                  id: 'gid://gitlab/GroupMember/1',
                  group: { ...WORLD.openGroup, id: WORLD.openGroup.gid, visibility: 'public' },
                },
                {
                  id: 'gid://gitlab/GroupMember/2',
                  group: { ...WORLD.closedGroup, id: WORLD.closedGroup.gid, visibility: 'private' },
                },
              ]),
            },
          };
        case 'EpicsAsAuthor':
          if (nulled || isUnreachable(path)) {
            return { group: null };
          }
          return {
            group: {
              epics: onePage(
                path === WORLD.openGroup.fullPath
                  ? [{ id: WORLD.epic.gid, iid: WORLD.epic.iid, title: 'An ordinary epic title' }]
                  : [],
              ),
            },
          };
        case 'EpicsAsWorkItemAssignee':
          return nulled || isUnreachable(path) ? { group: null } : { group: { workItems: onePage([]) } };
        case 'EpicInfo':
          return nulled || isUnreachable(path) ? { group: null } : { group: { epic: epicRecord() } };
        case 'EpicNotes':
          return nulled || isUnreachable(path) ? { group: null } : { group: { epic: { notes: onePage([]) } } };
        case 'IssuesAsAuthor':
          return { issues: onePage([issueNode(WORLD.openIssue, WORLD.openProject)]) };
        case 'IssuesAsAssignee':
          return { issues: onePage([issueNode(WORLD.closedIssue, WORLD.closedProject)]) };
        case 'IssueNotes': {
          const issue = gidTail(String(variables.id ?? ''));
          const project = ISSUE_PROJECT[issue] === 'closed' ? WORLD.closedProject : WORLD.openProject;
          if (nulled || isUnreachable(project.fullPath)) {
            return { issue: null };
          }
          return { issue: { notes: onePage([]) } };
        }
        // `projects(ids:)` filters an unreadable project out of the connection rather than
        // nulling it, which is a third arrival of the same disposition.
        case 'ProjectDetails':
        case 'projectDetailsGid': {
          const wanted = (ids ?? []).filter((id) => !nulled && !isUnreachable(id));
          return {
            projects: {
              nodes: wanted.map((id) => (gidTail(id) === String(WORLD.openProject.id) ? openProject : closedProject)),
            },
          };
        }
        case 'projectDetails':
          if (nulled || isUnreachable(path)) {
            return { project: null };
          }
          return { project: path === WORLD.openProject.fullPath ? openProject : closedProject };
        case 'AuthoredMergeRequests':
          return {
            user: {
              authoredMergeRequests: onePage([
                mergeRequestNode(WORLD.openMergeRequest, WORLD.openProject, WORLD.openGroup),
              ]),
            },
          };
        case 'ReviewedMergeRequests':
          return {
            user: {
              reviewRequestedMergeRequests: onePage([
                mergeRequestNode(WORLD.closedMergeRequest, WORLD.closedProject, WORLD.closedGroup),
              ]),
            },
          };
        case 'AssignedMergeRequests':
          return { user: { assignedMergeRequests: onePage([]) } };
        case 'GetMRNotes':
          return nulled || isUnreachable(path)
            ? { project: null }
            : { project: { mergeRequest: { notes: onePage([]) } } };
        case 'GetMRCommits':
          return nulled || isUnreachable(path)
            ? { project: null }
            : { project: { mergeRequest: { commits: onePage([]) } } };
        case 'GetMRPipelines':
          return nulled || isUnreachable(path)
            ? { project: null }
            : { project: { mergeRequest: { pipelines: onePage([]) } } };
        case 'GetMRDetails':
          return nulled || isUnreachable(path) ? { project: null } : { project: { mergeRequests: { nodes: [] } } };
        case 'projectIssueEpic':
          if (nulled || isUnreachable(path)) {
            return { project: null };
          }
          return {
            project: {
              ...openProject,
              issues: {
                nodes: [
                  {
                    confidential: false,
                    id: WORLD.openIssue.gid,
                    iid: WORLD.openIssue.iid,
                    title: 'An ordinary issue title',
                    webUrl: `${WORLD.instanceUrl}/${WORLD.openProject.fullPath}/-/issues/${WORLD.openIssue.iid}`,
                    epic: {
                      id: WORLD.epic.gid,
                      iid: WORLD.epic.iid,
                      title: 'An ordinary epic title',
                      webUrl: `${WORLD.instanceUrl}/groups/${WORLD.openGroup.fullPath}/-/epics/${WORLD.epic.iid}`,
                      group: {
                        fullPath: WORLD.openGroup.fullPath,
                        visibility: 'public',
                        id: WORLD.openGroup.gid,
                      },
                    },
                  },
                ],
              },
            },
          };
        case 'EpicHierarchy':
          return nulled || isUnreachable(path) ? { group: null } : { group: { epic: epicHierarchyNode() } };
        case 'IssueToMRs':
          if (nulled || isUnreachable(path)) {
            return { project: null };
          }
          return {
            project: {
              issue: {
                id: WORLD.openIssue.gid,
                title: 'An ordinary issue title',
                webUrl: `${WORLD.instanceUrl}/${WORLD.openProject.fullPath}/-/issues/${WORLD.openIssue.iid}`,
                confidential: false,
                relatedMergeRequests: { nodes: [] },
              },
            },
          };
        case 'Users':
          return {
            users: {
              nodes: (variables.usernames as string[]).map((username) => ({
                username,
                bio: null,
                avatarUrl: null,
                createdAt: `${WORLD.year - 3}-01-01T00:00:00Z`,
                groupCount: 1,
                jobTitle: null,
                organization: null,
                starredProjects: { nodes: [] },
              })),
            },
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
      return Promise.resolve({ username: WORLD.username } as T);
    }
    if (pathname.endsWith('/personal_access_tokens/self')) {
      // A legacy token, so nothing is withheld for the token's class and every query is sent.
      return Promise.resolve({ granular: false } as T);
    }
    if (collection === 'groups') {
      return Promise.resolve(
        groupDetails(
          ref === WORLD.openGroup.fullPath || ref === String(WORLD.openGroup.id) ? WORLD.openGroup : WORLD.closedGroup,
        ) as T,
      );
    }
    if (rest.includes('related_issues')) {
      // One in the project the subject can read, one in the fork it cannot.
      return Promise.resolve([
        {
          id: Number(gidTail(WORLD.openIssue.gid)),
          iid: Number(WORLD.openIssue.iid),
          project_id: WORLD.openProject.id,
          confidential: false,
        },
        {
          id: Number(gidTail(WORLD.foreignIssue.gid)),
          iid: Number(WORLD.foreignIssue.iid),
          project_id: WORLD.closedProject.id,
          confidential: false,
        },
      ] as T);
    }
    if (rest.includes('links')) {
      return Promise.resolve([] as T);
    }
    if (rest.includes('jobs')) {
      return Promise.resolve([{ duration: 12, status: 'success' }] as T);
    }
    if (collection === 'projects') {
      return Promise.resolve(
        projectDetails(
          ref === WORLD.openProject.fullPath || ref === String(WORLD.openProject.id)
            ? WORLD.openProject
            : WORLD.closedProject,
        ) as T,
      );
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

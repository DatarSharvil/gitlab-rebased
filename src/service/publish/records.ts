import { gql } from 'graphql-request';
import { CONNECTION_PAGE, type GitLabApiClient } from '~/cli/client';
import type { GroupInfoClient } from '~/cli/groups/group_info_client';
import { MERGE_REQUEST_VARIANTS } from '~/cli/merge_request/merge_request_variants';
import type { ProjectInfoClient } from '~/cli/projects/project_info_client';
import { classify, EPIC } from '~/cli/publishability/privacy';
import type { PublishedData } from '~/cli/published_data';
import { batchedByProject } from '~/cli/run/batching';
import type { Issue, MergeRequest } from '~/shared/networkGraphSchema';
import { itemised } from '~/web/projections/population';

// Each scores under GitLab's authenticated complexity limit of 250 at a full page: 65, 83 and 32. Measured 2026-09-28.
const issuesQuery = gql`
  query PublishCheckIssues($fullPath: ID!, $iids: [String!]!) {
    project(fullPath: $fullPath) {
      id
      issues(iids: $iids, first: ${CONNECTION_PAGE}) {
        nodes {
          iid
          confidential
          author {
            username
          }
          assignees(first: ${CONNECTION_PAGE}) {
            nodes {
              username
            }
          }
        }
      }
    }
  }
`;

const mergeRequestsQuery = gql`
  query PublishCheckMergeRequests($fullPath: ID!, $iids: [String!]!) {
    project(fullPath: $fullPath) {
      id
      mergeRequests(iids: $iids, first: ${CONNECTION_PAGE}) {
        nodes {
          iid
          author {
            username
          }
          reviewers(first: ${CONNECTION_PAGE}) {
            nodes {
              username
            }
          }
        }
      }
    }
  }
`;

// A subgroup numbers its epics apart from its parent, so an iid names one epic only in the group holding it.
const epicsQuery = gql`
  query PublishCheckEpics($fullPath: ID!, $iids: [ID!]) {
    group(fullPath: $fullPath) {
      id
      epics(iids: $iids, first: ${CONNECTION_PAGE}, includeDescendantGroups: false) {
        nodes {
          iid
          confidential
          author {
            username
          }
          participants(first: ${CONNECTION_PAGE}) {
            nodes {
              username
            }
          }
        }
      }
    }
  }
`;

interface Named {
  readonly username: string;
}

interface Nodes<Node> {
  readonly nodes: readonly Node[];
}

interface People {
  readonly author: string | undefined;
  readonly others: readonly string[];
}

interface Returned {
  readonly iid: string;
  readonly confidential: boolean;
  readonly people: People;
}

interface Kind<Data> {
  readonly query: string;
  readonly read: (data: Data) => { readonly id: string; readonly records: readonly Returned[] } | null;
}

const peopleOf = (author: Named | null, others: readonly Named[]): People => ({
  author: author?.username,
  others: others.map(({ username }) => username),
});

interface IssueNode {
  readonly iid: string;
  readonly confidential: boolean;
  readonly author: Named | null;
  readonly assignees: Nodes<Named>;
}

const ISSUES: Kind<{ project: { id: string; issues: Nodes<IssueNode> } | null }> = {
  query: issuesQuery,
  read: ({ project }) =>
    project && {
      id: project.id,
      records: project.issues.nodes.map(({ iid, confidential, author, assignees }) => ({
        iid,
        confidential,
        people: peopleOf(author, assignees.nodes),
      })),
    },
};

interface MergeRequestNode {
  readonly iid: string;
  readonly author: Named | null;
  readonly reviewers: Nodes<Named>;
}

const MERGE_REQUESTS: Kind<{ project: { id: string; mergeRequests: Nodes<MergeRequestNode> } | null }> = {
  query: mergeRequestsQuery,
  read: ({ project }) =>
    project && {
      id: project.id,
      records: project.mergeRequests.nodes.map(({ iid, author, reviewers }) => ({
        iid,
        confidential: false,
        people: peopleOf(author, reviewers.nodes),
      })),
    },
};

interface EpicNode {
  readonly iid: string;
  readonly confidential: boolean;
  readonly author: Named | null;
  readonly participants: Nodes<Named>;
}

const EPICS: Kind<{ group: { id: string; epics: Nodes<EpicNode> } | null }> = {
  query: epicsQuery,
  read: ({ group }) =>
    group && {
      id: group.id,
      records: group.epics.nodes.map(({ iid, confidential, author, participants }) => ({
        iid,
        confidential,
        people: peopleOf(author, participants.nodes),
      })),
    },
};

interface Claim {
  readonly path: string;
  readonly projectId?: string;
  readonly iid: string;
  readonly people?: People;
}

const keyOf = ({ path, iid }: { path: string; iid: string }): string => `${path} ${iid}`;

const numberIn = (webUrl: string): string => webUrl.slice(webUrl.lastIndexOf('/') + 1);

const AN_EPIC = /^\/groups\/(.+)\/-\/(?:epics|work_items)\/(\d+)$/;

const epicAt = (instance: string, webUrl: string, people?: People): Claim => {
  const [, path = '', iid = ''] = AN_EPIC.exec(webUrl.slice(instance.length)) ?? [];

  return { path, iid, people };
};

const nodeClaims = (nodes: readonly (Issue | MergeRequest)[]): Claim[] =>
  nodes.flatMap((node) =>
    node.isPrivate ? [] : [{ path: node.projectFullPath, projectId: node.projectGid, iid: numberIn(node.webUrl) }],
  );

const issueClaims = (report: PublishedData): Claim[] => [
  ...itemised(report.issues).map(({ projectFullPath, projectId, iid, authorUsername, assigneeUsernames }) => ({
    path: projectFullPath,
    projectId,
    iid,
    people: { author: authorUsername, others: assigneeUsernames },
  })),
  ...nodeClaims(report.network_graph.issues),
];

const mergeRequestClaims = (report: PublishedData): Claim[] => [
  ...MERGE_REQUEST_VARIANTS.flatMap(({ file }) =>
    itemised(report[file]).map(({ projectFullPath, projectId, iid, authorUsername, reviewerUsernames }) => ({
      path: projectFullPath,
      projectId,
      iid,
      people: { author: authorUsername, others: reviewerUsernames },
    })),
  ),
  ...nodeClaims(report.network_graph.mergeRequests),
];

const epicClaims = (report: PublishedData, instance: string): Claim[] => [
  ...itemised(report.epics).map(({ webUrl, authorUsername, participantUsernames }) =>
    epicAt(instance, webUrl, { author: authorUsername, others: participantUsernames }),
  ),
  ...report.network_graph.epics.flatMap((node) => (node.isPrivate ? [] : [epicAt(instance, node.webUrl)])),
];

const sorted = (names: readonly string[]): string => JSON.stringify([...names].sort());

const samePeople = (claimed: People, returned: People): boolean =>
  claimed.author === returned.author && sorted(claimed.others) === sorted(returned.others);

interface Answers {
  readonly answeringIds: readonly string[];
  readonly holds: (claim: Claim) => boolean;
}

const askedAbout = async <Data>(
  client: GitLabApiClient,
  kind: Kind<Data>,
  claims: readonly Claim[],
): Promise<Answers> => {
  const distinct = new Map(claims.map((claim) => [keyOf(claim), claim]));
  const ids = new Map<string, string>();
  const returned = new Map<string, Returned>();

  await Promise.all(
    batchedByProject(distinct.values(), ({ path }) => path, CONNECTION_PAGE).map(async ({ projectFullPath, batch }) => {
      const answer = kind.read(
        await client.fetchGql<Data>(kind.query, { fullPath: projectFullPath, iids: batch.map(({ iid }) => iid) }),
      );

      if (answer === null) return;
      ids.set(projectFullPath, answer.id);
      for (const record of answer.records) returned.set(keyOf({ path: projectFullPath, iid: record.iid }), record);
    }),
  );

  // GraphQL answers alike for a record that does not exist and one the sender cannot read: both are refused.
  const holds = (claim: Claim): boolean => {
    const record = returned.get(keyOf(claim));

    if (record === undefined || record.confidential) return false;
    if (claim.projectId !== undefined && ids.get(claim.path) !== claim.projectId) return false;
    return claim.people === undefined || samePeople(claim.people, record.people);
  };

  return { answeringIds: [...ids.values()], holds };
};

export const recordsReturned = async (
  report: PublishedData,
  instance: string,
  { client, projects, groups }: { client: GitLabApiClient; projects: ProjectInfoClient; groups: GroupInfoClient },
): Promise<boolean> => {
  const issues = issueClaims(report);
  const mergeRequests = mergeRequestClaims(report);
  const epics = epicClaims(report, instance);

  const [issuesFound, mergeRequestsFound, epicsFound] = await Promise.all([
    askedAbout(client, ISSUES, issues),
    askedAbout(client, MERGE_REQUESTS, mergeRequests),
    askedAbout(client, EPICS, epics),
  ]);

  if (!issues.every(issuesFound.holds) || !mergeRequests.every(mergeRequestsFound.holds)) return false;
  if (!epics.every(epicsFound.holds)) return false;

  for (const groupRef of epicsFound.answeringIds) {
    if ((await classify(EPIC, { confidential: false, groupRef }, projects, groups)).isPrivate) return false;
  }
  return true;
};

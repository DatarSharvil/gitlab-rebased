import { gql } from 'graphql-request';
import { CONNECTION_PAGE, type GitLabApiClient } from '~/cli/client';
import type { GroupInfoClient } from '~/cli/groups/group_info_client';
import { MERGE_REQUEST_VARIANTS } from '~/cli/merge_request/merge_request_variants';
import type { ProjectInfoClient } from '~/cli/projects/project_info_client';
import { classify, EPIC } from '~/cli/publishability/privacy';
import { batchedByProject } from '~/cli/run/batching';
import { itemised } from '~/web/projections/population';
import type { PublicReport } from '../serving/publicReport';

// Each scores under GitLab's authenticated complexity limit of 250 at a full batch: 65, 83 and 125, on 2026-09-29.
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

const EPICS_AT_ONCE = 10;

const AN_ASKED_EPIC = /^epic\d+$/;

// GitLab names fewer participants under `group.epics` than under `group.epic`, which is what the gather asks.
const epicsQuery = (count: number): string => {
  const asked = Array.from({ length: count }, (_, at) => at);

  return gql`
    query PublishCheckEpics($fullPath: ID!, ${asked.map((at) => `$iid${at}: ID!`).join(', ')}) {
      group(fullPath: $fullPath) {
        id
        ${asked.map((at) => `epic${at}: epic(iid: $iid${at}) { ...PublishCheckEpic }`).join('\n')}
      }
    }

    fragment PublishCheckEpic on Epic {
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
  `;
};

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

interface Asked {
  readonly query: string;
  readonly variables: Record<string, unknown>;
}

interface Kind<Data> {
  readonly atOnce: number;
  readonly ask: (fullPath: string, iids: readonly string[]) => Asked;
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

const inOneList =
  (query: string) =>
  (fullPath: string, iids: readonly string[]): Asked => ({ query, variables: { fullPath, iids } });

const ISSUES: Kind<{ project: { id: string; issues: Nodes<IssueNode> } | null }> = {
  atOnce: CONNECTION_PAGE,
  ask: inOneList(issuesQuery),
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
  atOnce: CONNECTION_PAGE,
  ask: inOneList(mergeRequestsQuery),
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

const EPICS: Kind<{ group: ({ id: string } & Record<`epic${number}`, EpicNode | null>) | null }> = {
  atOnce: EPICS_AT_ONCE,
  ask: (fullPath, iids) => ({
    query: epicsQuery(iids.length),
    variables: { fullPath, ...Object.fromEntries(iids.map((iid, at) => [`iid${at}`, iid])) },
  }),
  read: ({ group }) =>
    group && {
      id: group.id,
      records: Object.entries(group)
        .filter((field): field is [string, EpicNode] => AN_ASKED_EPIC.test(field[0]) && field[1] !== null)
        .map(([, { iid, confidential, author, participants }]) => ({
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

const nodeClaims = (nodes: PublicReport['network_graph']['issues' | 'mergeRequests']): Claim[] =>
  nodes.map(({ projectFullPath, projectGid, webUrl }) => ({
    path: projectFullPath,
    projectId: projectGid,
    iid: numberIn(webUrl),
  }));

const issueClaims = (report: PublicReport): Claim[] => [
  ...itemised(report.issues).map(({ projectFullPath, projectId, iid, authorUsername, assigneeUsernames }) => ({
    path: projectFullPath,
    projectId,
    iid,
    people: { author: authorUsername, others: assigneeUsernames },
  })),
  ...nodeClaims(report.network_graph.issues),
];

const mergeRequestClaims = (report: PublicReport): Claim[] => [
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

const epicClaims = (report: PublicReport, instance: string): Claim[] => [
  ...itemised(report.epics).map(({ webUrl, authorUsername, participantUsernames }) =>
    epicAt(instance, webUrl, { author: authorUsername, others: participantUsernames }),
  ),
  ...report.network_graph.epics.map(({ webUrl }) => epicAt(instance, webUrl)),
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
    batchedByProject(distinct.values(), ({ path }) => path, kind.atOnce).map(async ({ projectFullPath, batch }) => {
      const answers = await client.askInHalves(batch, async (part) => {
        const { query, variables } = kind.ask(
          projectFullPath,
          part.map(({ iid }) => iid),
        );
        return kind.read(await client.fetchGql<Data>(query, variables));
      });

      for (const answer of answers) {
        if (answer === null) continue;
        ids.set(projectFullPath, answer.id);
        for (const record of answer.records) returned.set(keyOf({ path: projectFullPath, iid: record.iid }), record);
      }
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
  report: PublicReport,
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

  const verdicts = await Promise.all(
    epicsFound.answeringIds.map((groupRef) => classify(EPIC, { confidential: false, groupRef }, projects, groups)),
  );

  return verdicts.every(({ isPrivate }) => !isPrivate);
};

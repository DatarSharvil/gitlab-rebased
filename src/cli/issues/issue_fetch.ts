import { gql } from 'graphql-request';
import type { RunCapabilities } from '~/shared/capabilities';
import { ISSUE_BATCH } from '../batching';
import { CONNECTION_PAGE, type Connection } from '../client';
import type { ProjectGroup, Visibility } from '../projects/project_info';
import type { Bounded } from '../truncation';

const issueQuery = (operationName: string, subjectFilter: string, capabilities: RunCapabilities): string => gql`
  query ${operationName}($username: String!, $after: String, $startDate: Time!, $endDate: Time!) {
    issues(
      ${subjectFilter}
      first: 100
      after: $after
      createdAfter: $startDate
      createdBefore: $endDate
      updatedAfter: $startDate
    ) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        id
        iid
        title
        webUrl
        createdAt
        closedAt
        state
        confidential
        projectId
        milestone {
          title
        }
        author {
          username
        }
        assignees(first: 100) {
          pageInfo {
            hasNextPage
          }
          nodes {
            username
          }
        }
        ${capabilities.issueWeight ? 'weight' : ''}
        ${
          capabilities.epics
            ? `epic {
          id
          title
          confidential
        }`
            : ''
        }
        ${
          // One, because one is the whole of what is read: the published field is whether the
          // issue is blocked at all. Bounded at what the answer needs rather than at a page, so an
          // issue blocked by two hundred others is answered completely by one node.
          capabilities.issueBlocking
            ? `blockedByIssues(first: 1) {
          nodes {
            id
          }
        }`
            : ''
        }
        labels(first: 100) {
          pageInfo {
            hasNextPage
          }
          nodes {
            title
          }
        }
      }
    }
  }
`;

export const issueAuthoredQuery = (capabilities: RunCapabilities): string =>
  issueQuery('IssuesAsAuthor', 'authorUsername: $username', capabilities);

export const issueAssignedQuery = (capabilities: RunCapabilities): string =>
  issueQuery('IssuesAsAssignee', 'assigneeUsernames: [$username]', capabilities);

/**
 * One comment, shared between the batch below and the continuation that walks one issue's
 * connection on past its first page — off one fragment, because a field added to the page and not
 * to the continuation is a walk whose later pages come back short.
 */
const COMMENTED_BY = gql`
  fragment CommentedBy on Note {
    internal
    author {
      username
    }
  }
`;

/**
 * The comments of a project's issues, a page of iids at a time. `projectIssueEpic` and `IssueToMRs`
 * ask the same way about the same issues, and the 47 issues of the reference run stop costing 47
 * requests.
 *
 * The cursor cannot be a variable of this query. One document has one `$after` and this one carries
 * a hundred issues' connections, so the same cursor would be applied to all of them. The first page
 * rides along, and only an issue that overflowed it is asked again — through the continuation
 * below, which is what `completeConnection` is for.
 *
 * The outer connection is bounded rather than walked, by the iids it is handed, and says so with a
 * `pageInfo`: a batch cut wrong is a line in the job log rather than issues silently published with
 * comments nobody wrote.
 */
export const issueNotesQuery = gql`
  ${COMMENTED_BY}

  query IssueNotes($fullPath: ID!, $iids: [String!]!) {
    project(fullPath: $fullPath) {
      issues(iids: $iids, first: ${ISSUE_BATCH}) {
        pageInfo {
          hasNextPage
        }
        nodes {
          iid
          notes(filter: ONLY_COMMENTS, first: ${CONNECTION_PAGE}) {
            pageInfo {
              hasNextPage
              endCursor
            }
            nodes {
              ...CommentedBy
            }
          }
        }
      }
    }
  }
`;

/** The rest of one issue's comments, for the issue whose first page promised more. */
export const issueCommentsQuery = gql`
  ${COMMENTED_BY}

  query IssueComments($fullPath: ID!, $iid: String!, $after: String) {
    project(fullPath: $fullPath) {
      issue(iid: $iid) {
        notes(filter: ONLY_COMMENTS, first: ${CONNECTION_PAGE}, after: $after) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            ...CommentedBy
          }
        }
      }
    }
  }
`;

export interface BlockedByIssue {
  id: string;
}

export interface IssueLabel {
  title: string;
}

export interface IssueEpic {
  id: string;
  title: string;
  confidential: boolean;
}

export interface IssueNote {
  internal: boolean;
  author: {
    username: string;
  };
}

/** What the shared project client holds, in the fields an issue reads off its project. */
export interface Project {
  id: string;
  name: string;
  fullPath: string;
  visibility: Visibility;
  group?: ProjectGroup;
}

export interface Issue {
  id: string;
  iid: string;
  title: string;
  webUrl: string;
  createdAt: string;
  closedAt: string | null;
  state: string;
  confidential: boolean;
  projectId: string;
  milestone?: {
    title: string;
  } | null;
  // Optional because the query only selects these where the instance has them, so every read
  // has to say what it means on an instance that does not.
  weight?: number | null;
  epic?: IssueEpic;
  blockedByIssues?: {
    nodes: BlockedByIssue[];
  };
  labels: Bounded<IssueLabel>;
  notes?: {
    nodes: IssueNote[];
  };
  project?: Project;
  author?: {
    username: string;
  };
  assignees?: Bounded<{ username: string }>;
}

export interface GitLabIssues {
  issues: Connection<Issue>;
}

export interface IssueNotesQuery {
  fullPath: string;
  iids: string[];
}

/** One issue on the batch's answer: the iid it was asked for by, and the first page of its comments. */
export interface IssueComments {
  iid: string;
  notes: Connection<IssueNote>;
}

/**
 * `project` resolves `null` for a project outside the token's reach — a clean `200` with no
 * `errors` entry beside it — so the nullability is what stands in for the error there is none of.
 */
export interface IssueNotesResponse {
  project: {
    issues?: Bounded<IssueComments> | null;
  } | null;
}

export interface IssueCommentsQuery {
  fullPath: string;
  iid: string;
}

/**
 * An issue the token cannot read is left out of the connection above rather than nulled, so this is
 * only ever reached for an issue the batch answered for — and the root stays nullable because a
 * permission can be withdrawn between the two requests.
 */
export interface IssueCommentsResponse {
  project: {
    issue: {
      notes: Connection<IssueNote>;
    } | null;
  } | null;
}

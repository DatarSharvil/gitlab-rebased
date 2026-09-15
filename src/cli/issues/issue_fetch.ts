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
          // One, because the published field is only whether the issue is blocked at all.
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

const COMMENTED_BY = gql`
  fragment CommentedBy on Note {
    internal
    author {
      username
    }
  }
`;

/**
 * The cursor cannot be a variable: one `$after` per document, and this carries a hundred issues' connections.
 * The outer connection is bounded by the iids it is handed; its `pageInfo` is what reports a batch cut wrong.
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
  // Selected only where the instance has them, so every read has to say what it means where it does not.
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

export interface IssueComments {
  iid: string;
  notes: Connection<IssueNote>;
}

/** `project` resolves `null` for a project outside the token's reach — a clean `200`, no `errors` beside it. */
export interface IssueNotesResponse {
  project: {
    issues?: Bounded<IssueComments> | null;
  } | null;
}

export interface IssueCommentsQuery {
  fullPath: string;
  iid: string;
}

/** Nullable for a permission withdrawn between requests; an unreadable issue is left out of the batch, not nulled. */
export interface IssueCommentsResponse {
  project: {
    issue: {
      notes: Connection<IssueNote>;
    } | null;
  } | null;
}

import { gql } from 'graphql-request';
import type { RunCapabilities } from '~/shared/capabilities';
import type { Connection } from '../client';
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

export const issueNotesQuery = gql`
  query IssueNotes($id: IssueID!, $after: String) {
    issue(id: $id) {
      notes(filter: ONLY_COMMENTS, first: 100, after: $after) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          internal
          author {
            username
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

export interface IssueNotesResponse {
  issue: {
    notes: Connection<IssueNote>;
  } | null;
}

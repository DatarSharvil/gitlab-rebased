import { gql } from 'graphql-request';
import type { InstanceCapabilities } from '../capabilities/capabilities_etl';

const issueQuery = (operationName: string, subjectFilter: string, capabilities: InstanceCapabilities): string => gql`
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
        updatedAt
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
        assignees {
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
          capabilities.issueBlocking
            ? `blockedByIssues {
          nodes {
            id
            title
          }
        }`
            : ''
        }
        labels {
          nodes {
            title
          }
        }
      }
    }
  }
`;

export const issueAuthoredQuery = (capabilities: InstanceCapabilities): string =>
  issueQuery('IssuesAsAuthor', 'authorUsername: $username', capabilities);

export const issueAssignedQuery = (capabilities: InstanceCapabilities): string =>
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
          id
          internal
          author {
            username
          }
          body
          createdAt
        }
      }
    }
  }
`;

export const projectDetailsQuery = gql`
  query ProjectDetails($ids: [ID!]!) {
    projects(ids: $ids) {
      nodes {
        id
        name
        fullPath
        visibility
        group {
          id
          fullPath
          visibility
        }
      }
    }
  }
`;

export interface BlockedByIssue {
  id: string;
  title: string;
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
  id: string;
  internal: boolean;
  author: {
    username: string;
  };
  body: string;
  createdAt: string;
}

export interface Project {
  id: string;
  name: string;
  fullPath: string;
  visibility: 'public' | 'private';
  group?: {
    id: string;
    fullPath: string;
    visibility: 'public' | 'private';
  };
}

export interface Issue {
  id: string;
  iid: string;
  title: string;
  webUrl: string;
  createdAt: string;
  updatedAt: string | null;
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
  labels: {
    nodes: IssueLabel[];
  };
  notes?: {
    nodes: IssueNote[];
  };
  project?: Project;
  author?: {
    username: string;
  };
  assignees?: {
    nodes: {
      username: string;
    }[];
  };
}

export interface GitLabIssues {
  issues: {
    pageInfo: {
      hasNextPage: boolean;
      endCursor: string;
    };
    nodes: Issue[];
  };
}

export interface IssueNotesResponse {
  issue: {
    notes: {
      pageInfo: {
        hasNextPage: boolean;
        endCursor: string;
      };
      nodes: IssueNote[];
    };
  };
}

export interface ProjectResponse {
  projects: {
    nodes: Project[];
  };
}

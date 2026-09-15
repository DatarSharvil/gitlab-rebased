import { gql } from 'graphql-request';
import type { Connection } from '../../client';
import type { Bounded } from '../../truncation';

export interface EpicHierarchyQuery {
  groupPath: string;
  epicIid: string;
}

interface GroupFields {
  visibility: 'private' | 'public';
  name: string;
  fullPath: string;
  id: string;
}

export interface EpicIssueFields {
  id: string;
  iid: string;
  name: string;
  confidential: boolean;
  projectId: string;
}

export interface EpicDetails {
  id: string;
  iid: string;
  title: string;
  confidential: boolean;
  webUrl: string;
  state: string;
  author: {
    username: string;
  };
  group: GroupFields;
  issues: Connection<EpicIssueFields>;
}

export interface EpicHierarchyResponse {
  group: {
    epic:
      | (EpicDetails & {
          ancestors: Bounded<EpicDetails>;
        })
      | null;
  } | null;
}

export interface EpicIssuesResponse {
  group: {
    epic: {
      issues: Connection<EpicIssueFields>;
    } | null;
  } | null;
}

/**
 * `ancestors` is bounded because GitLab caps the nesting; `issues` is not, so it selects a cursor and is walked.
 * The cursor cannot be a variable: one `$after` per document, and this has an epic and every ancestor of it.
 */
const ISSUE_FIELDS = gql`
  fragment IssueFields on EpicIssue {
    id
    iid
    name
    confidential
    projectId
  }
`;

export const query = gql`
  fragment GroupFields on Group {
    visibility
    name
    fullPath
    id
  }

  ${ISSUE_FIELDS}

  fragment EpicDetails on Epic {
    id
    iid
    title
    confidential
    webUrl
    state
    author {
      username
    }
    group {
      ...GroupFields
    }
    issues(first: 100) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        ...IssueFields
      }
    }
  }

  query EpicHierarchy($groupPath: ID!, $epicIid: ID!) {
    group(fullPath: $groupPath) {
      epic(iid: $epicIid) {
        ...EpicDetails
        ancestors(first: 100) {
          pageInfo {
            hasNextPage
          }
          nodes {
            ...EpicDetails
          }
        }
      }
    }
  }
`;

export const epicIssuesQuery = gql`
  ${ISSUE_FIELDS}

  query EpicIssues($groupPath: ID!, $epicIid: ID!, $after: String) {
    group(fullPath: $groupPath) {
      epic(iid: $epicIid) {
        issues(first: 100, after: $after) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            ...IssueFields
          }
        }
      }
    }
  }
`;

import { gql } from 'graphql-request';
import type { Connection } from '../../client';
import type { Bounded } from '../../run/truncation';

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

interface EpicDetails {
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

/** `ancestors` is bounded because GitLab caps epic nesting; `issues` is not, so it selects a cursor and is walked. */
const ISSUE_FIELDS = gql`
  fragment IssueFields on EpicIssue {
    id
    iid
    name
    confidential
    projectId
  }
`;

export const epicHierarchyQuery = gql`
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

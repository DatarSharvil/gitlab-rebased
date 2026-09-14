import { gql } from 'graphql-request';
import type { Connection } from '../../client';
import type { Bounded } from '../../truncation';

/** Which epic, for the hierarchy query and for the walk over that epic's issues alike. */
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

/** The rest of one epic's issues, for the epic — or the ancestor — whose first page promised more. */
export interface EpicIssuesResponse {
  group: {
    epic: {
      issues: Connection<EpicIssueFields>;
    } | null;
  } | null;
}

/**
 * An epic, the epics above it, and the issues under each — the graph's whole expansion out of one
 * epic, in one request.
 *
 * `ancestors` is bounded: an epic sits under as many epics as its group sits under groups, and
 * GitLab caps that nesting far below a page. `issues` has no such bound — an epic holds as many
 * issues as somebody puts under it — so it selects a cursor, and `EpicIssues` below walks it.
 *
 * The cursor cannot be a variable of this query. One document has one `$after` and this one has an
 * epic and every ancestor of it, so the same cursor would be applied to all of them. The page rides
 * along, and only the epic that overflowed it is asked again.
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

/**
 * Off the same fragment as the page it continues, because a field added to one and not the other
 * is a walk whose later pages come back short — which is the defect this whole change is about.
 */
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

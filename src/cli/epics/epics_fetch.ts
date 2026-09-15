import { gql } from 'graphql-request';
import type { Connection } from '../client';
import type { Bounded } from '../truncation';

/**
 * `Group.epics` rather than `workItems(types: [EPIC])`: a granular token has every work item filtered out, silently.
 * Descendants are excluded because this walks every group: left on, an epic comes back once per ancestor.
 */
export const epicAuthoredQuery = gql`
  query EpicsAsAuthor($fullPath: ID!, $username: String!, $after: String) {
    group(fullPath: $fullPath) {
      epics(first: 100, after: $after, authorUsername: $username, includeDescendantGroups: false) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          id
          iid
          title
        }
      }
    }
  }
`;

/** Nothing else filters epics by assignee, and a granular token may not read a work item. */
export const epicAssignedWorkItemsQuery = gql`
  query EpicsAsWorkItemAssignee($fullPath: ID!, $username: String!, $after: String) {
    group(fullPath: $fullPath) {
      workItems(types: [EPIC], first: 100, after: $after, assigneeUsernames: [$username]) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          id
          iid
          title
        }
      }
    }
  }
`;

export const epicDetailsQuery = gql`
  query EpicInfo($fullPath: ID!, $iid: ID!) {
    group(fullPath: $fullPath) {
      epic(iid: $iid) {
        id
        iid
        createdAt
        updatedAt
        closedAt
        author {
          username
        }
        labels(first: 100) {
          pageInfo {
            hasNextPage
          }
          nodes {
            title
          }
        }
        state
        title
        webUrl
        confidential
        participants(first: 100) {
          pageInfo {
            hasNextPage
          }
          nodes {
            username
          }
        }
        ancestors(first: 100) {
          pageInfo {
            hasNextPage
          }
          nodes {
            id
            webUrl
            title
          }
        }
        group {
          id
          fullPath
          visibility
        }
      }
    }
  }
`;

export const epicNotesQuery = gql`
  query EpicNotes($fullPath: ID!, $iid: ID!, $after: String) {
    group(fullPath: $fullPath) {
      epic(iid: $iid) {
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
  }
`;

export interface EpicRef {
  id: string;
  iid: string;
  title: string;
}

export interface EpicWorkItemsResponse {
  group: {
    workItems?: Connection<EpicRef>;
  } | null;
}

export interface EpicsResponse {
  group: {
    epics?: Connection<EpicRef>;
  } | null;
}

export interface EpicNote {
  internal: boolean;
  author: {
    username: string;
  };
}

export interface EpicNotesResponse {
  group: {
    epic: {
      notes?: Connection<EpicNote> | null;
    } | null;
  } | null;
}

export interface EpicAncestor {
  id: string;
  webUrl: string;
  title: string;
}

export interface Epic {
  id: string;
  iid: string;
  createdAt: string;
  updatedAt: string | null;
  closedAt: string | null;
  author: {
    username: string;
  };
  state: string;
  title: string;
  webUrl: string;
  confidential: boolean;
  participants: Bounded<{ username: string }>;
  labels?: Bounded<{ title: string }>;
  notes?: {
    nodes: EpicNote[];
  };
  ancestors: Bounded<EpicAncestor>;
  group: {
    id: string;
    fullPath: string;
    visibility: 'public' | 'private';
  };
}

/** Both roots resolve `null` for a group outside the token's reach, under a clean `200` and no `errors`. */
export interface EpicDetailsResponse {
  group: {
    epic: Epic | null;
  } | null;
}

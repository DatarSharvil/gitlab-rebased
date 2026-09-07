import { gql } from 'graphql-request';

/**
 * `Group.epics` rather than `workItems(types: [EPIC])`: a granular token has every work item
 * filtered out of a connection, silently and with no error, while the legacy epic objects are
 * returned. Both routes carry the same `iid`, which is what the details query is keyed on.
 *
 * Descendants are excluded because this walks every group the user belongs to: left on, an epic
 * is returned once per ancestor, and the details query then looks it up by `iid` in a group that
 * does not hold it.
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

/**
 * No epic connection filters by assignee — `Group.epics` rejects the argument and the REST
 * endpoint ignores it and returns the whole group — so an assigned epic is reachable only as a
 * work item, which a granular token may not read. The run records that it could not collect them.
 */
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
        labels {
          nodes {
            title
          }
        }
        state
        title
        webUrl
        confidential
        participants {
          nodes {
            username
          }
        }
        ancestors {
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

/**
 * The little of an epic the two discovery queries agree on, and all the details query needs. Named
 * for what it is rather than for either route, because one returns work items and one does not.
 */
export interface EpicRef {
  id: string;
  iid: string;
  title: string;
}

export interface EpicWorkItemsResponse {
  group: {
    workItems?: {
      pageInfo: {
        hasNextPage: boolean;
        endCursor: string;
      };
      nodes: EpicRef[];
    };
  } | null;
}

export interface EpicsResponse {
  group: {
    epics?: {
      pageInfo: {
        hasNextPage: boolean;
        endCursor: string;
      };
      nodes: EpicRef[];
    };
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
      notes?: {
        pageInfo: {
          hasNextPage: boolean;
          endCursor: string;
        };
        nodes: EpicNote[];
      } | null;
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
  participants: {
    nodes: {
      username: string;
    }[];
  };
  labels?: {
    nodes: {
      title: string;
    }[];
  };
  notes?: {
    nodes: EpicNote[];
  };
  ancestors: {
    nodes: EpicAncestor[];
  };
  group: {
    id: string;
    fullPath: string;
    visibility: 'public' | 'private';
  };
}

/**
 * Both roots resolve `null` for a group outside the token's reach, under a clean `200` and with no
 * `errors` entry — so the type is the only thing that can make a caller decide.
 */
export interface EpicDetailsResponse {
  group: {
    epic: Epic | null;
  } | null;
}

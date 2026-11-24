import { gql } from 'graphql-request';
import { theYear } from '~/shared/years';
import type { Connection } from '../client';
import type { ETLConfig } from '../config';
import type { Asked } from '../run/batching';
import type { Bounded } from '../run/truncation';

const groupsByAlias =
  (operation: string, connection: string) =>
  (count: number): string => {
    const asked = Array.from({ length: count }, (_, at) => at);

    return gql`
      query ${operation}($username: String!, $startDate: Time!, $endDate: Time!, $after: String, ${asked.map((at) => `$fullPath${at}: ID!`).join(', ')}) {
        ${asked.map((at) => `group${at}: group(fullPath: $fullPath${at}) { ...Walked }`).join('\n')}
      }

      fragment Walked on Group {
        fullPath
        walked: ${connection} {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            iid
          }
        }
      }
    `;
  };

/** A granular token has every `workItems(types: [EPIC])` result filtered out, silently. */
export const epicAuthoredQuery = groupsByAlias(
  'EpicsAsAuthor',
  'epics(first: 100, after: $after, authorUsername: $username, createdAfter: $startDate, createdBefore: $endDate, includeDescendantGroups: false)',
);

/** Twenty score 163 of gitlab.com's complexity limit of 250, and twenty-five 203. Measured 2026-11-24. */
export const AUTHORED_GROUPS = 20;

/** Nothing else filters epics by assignee, and a granular token may not read a work item. */
export const epicAssignedWorkItemsQuery = groupsByAlias(
  'EpicsAsWorkItemAssignee',
  'workItems(types: [EPIC], first: 100, after: $after, assigneeUsernames: [$username], createdAfter: $startDate, createdBefore: $endDate)',
);

/** Ten score 163 of gitlab.com's complexity limit of 250, and fifteen 243. Measured 2026-11-24. */
export const ASSIGNED_GROUPS = 10;

export const askedByGroup =
  (query: (count: number) => string, { username, year }: ETLConfig) =>
  (fullPaths: readonly string[]): Asked => ({
    query: query(fullPaths.length),
    variables: {
      username,
      ...theYear(year),
      ...Object.fromEntries(fullPaths.map((fullPath, at) => [`fullPath${at}`, fullPath])),
    },
  });

interface WalkedGroup {
  fullPath: string;
  walked: Connection<EpicRef> | null;
}

export type WalkedGroups = Record<`group${number}`, WalkedGroup | null>;

// A subgroup numbers its epics apart from its parent, so an iid names one epic only in the group holding it.
export const epicsByIid = (operation: string, atOnce: number, fields: string) => {
  const query = gql`
    query ${operation}($fullPath: ID!, $iids: [ID!]) {
      group(fullPath: $fullPath) {
        id
        epics(iids: $iids, first: ${atOnce}, includeDescendantGroups: false) {
          nodes {
            ${fields}
          }
        }
      }
    }
  `;

  return (fullPath: string, iids: readonly string[]): Asked => ({ query, variables: { fullPath, iids } });
};

export interface EpicsByIid<Node> {
  group: { id: string; epics: { nodes: Node[] } } | null;
}

/** Five score 212 of gitlab.com's complexity limit of 250, and six 253. Measured 2026-10-20. */
export const EPIC_BATCH = 5;

export const askedForEpicDetails = epicsByIid(
  'EpicDetails',
  EPIC_BATCH,
  `
    id
    iid
    createdAt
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
    group {
      id
      fullPath
      visibility
    }
    notes(filter: ONLY_COMMENTS, first: 100) {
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
  `,
);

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
  iid: string;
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

export interface Epic {
  id: string;
  iid: string;
  createdAt: string;
  closedAt: string | null;
  author: {
    username: string;
  };
  state: string;
  title: string;
  webUrl: string;
  confidential: boolean;
  labels?: Bounded<{ title: string }>;
  notes: Connection<EpicNote>;
  group: {
    id: string;
    fullPath: string;
    visibility: 'public' | 'private';
  };
}

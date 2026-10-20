import { gql } from 'graphql-request';
import type { Connection } from '../client';
import type { Asked } from '../run/batching';
import type { Bounded } from '../run/truncation';

const groupsByAlias =
  (operation: string, connection: string) =>
  (count: number): string => {
    const asked = Array.from({ length: count }, (_, at) => at);

    return gql`
      query ${operation}($username: String!, $after: String, ${asked.map((at) => `$fullPath${at}: ID!`).join(', ')}) {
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
            createdAt
          }
        }
      }
    `;
  };

/** A granular token has every `workItems(types: [EPIC])` result filtered out, silently. */
export const epicAuthoredQuery = groupsByAlias(
  'EpicsAsAuthor',
  'epics(first: 100, after: $after, authorUsername: $username, includeDescendantGroups: false)',
);

/** Twenty score 183 of gitlab.com's complexity limit of 250, and twenty-five 228. Measured 2026-10-20. */
export const AUTHORED_GROUPS = 20;

/** Nothing else filters epics by assignee, and a granular token may not read a work item. */
export const epicAssignedWorkItemsQuery = groupsByAlias(
  'EpicsAsWorkItemAssignee',
  'workItems(types: [EPIC], first: 100, after: $after, assigneeUsernames: [$username])',
);

/** Ten score 183 of gitlab.com's complexity limit of 250, and fifteen 273. Measured 2026-10-20. */
export const ASSIGNED_GROUPS = 10;

export const askedByGroup =
  (query: (count: number) => string, username: string) =>
  (fullPaths: readonly string[]): Asked => ({
    query: query(fullPaths.length),
    variables: { username, ...Object.fromEntries(fullPaths.map((fullPath, at) => [`fullPath${at}`, fullPath])) },
  });

interface WalkedGroup {
  fullPath: string;
  walked: Connection<EpicRef> | null;
}

export type WalkedGroups = Record<`group${number}`, WalkedGroup | null>;

const AN_ASKED_EPIC = /^epic\d+$/;

// GitLab names fewer participants under `group.epics` than under `group.epic`, so each is asked by alias.
export const epicsByIid =
  (operation: string, fields: string) =>
  (count: number): string => {
    const asked = Array.from({ length: count }, (_, at) => at);

    return gql`
      query ${operation}($fullPath: ID!, ${asked.map((at) => `$iid${at}: ID!`).join(', ')}) {
        group(fullPath: $fullPath) {
          id
          ${asked.map((at) => `epic${at}: epic(iid: $iid${at}) { ...Asked }`).join('\n')}
        }
      }

      fragment Asked on Epic {
        ${fields}
      }
    `;
  };

export const askedByAlias =
  (query: (count: number) => string) =>
  (fullPath: string, iids: readonly string[]): Asked => ({
    query: query(iids.length),
    variables: { fullPath, ...Object.fromEntries(iids.map((iid, at) => [`iid${at}`, iid])) },
  });

export type AliasedEpics<Node> = { id: string } & Record<`epic${number}`, Node | null>;

export const answeredEpics = <Node>(group: AliasedEpics<Node>): Node[] =>
  Object.entries(group)
    .filter((field): field is [string, Node] => AN_ASKED_EPIC.test(field[0]) && field[1] !== null)
    .map(([, epic]) => epic);

/** Four score 205 of gitlab.com's complexity limit of 250, and five 255. Measured 2026-10-20. */
export const EPIC_BATCH = 4;

export const epicDetailsQuery = epicsByIid(
  'EpicDetails',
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
    participants(first: 100) {
      pageInfo {
        hasNextPage
      }
      nodes {
        username
      }
    }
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
  createdAt: string;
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
  participants: Bounded<{ username: string }>;
  labels?: Bounded<{ title: string }>;
  notes: Connection<EpicNote>;
  group: {
    id: string;
    fullPath: string;
    visibility: 'public' | 'private';
  };
}

export interface EpicDetailsResponse {
  group: AliasedEpics<Epic> | null;
}

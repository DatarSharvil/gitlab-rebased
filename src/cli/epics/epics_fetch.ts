import { gql } from 'graphql-request';
import type { Connection } from '../client';
import type { Asked } from '../run/batching';
import type { Bounded } from '../run/truncation';

/** A granular token has every `workItems(types: [EPIC])` result filtered out, silently. */
export const epicAuthoredQuery = gql`
  query EpicsAsAuthor($fullPath: ID!, $username: String!, $after: String) {
    group(fullPath: $fullPath) {
      epics(first: 100, after: $after, authorUsername: $username, includeDescendantGroups: false) {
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
          iid
          createdAt
        }
      }
    }
  }
`;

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

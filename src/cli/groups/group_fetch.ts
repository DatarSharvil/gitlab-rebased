import { gql } from 'graphql-request';
import type { Connection } from '../client';

export const userGroupsQuery = gql`
  query getUserGroups($username: String!, $after: String) {
    user(username: $username) {
      groupMemberships(first: 100, after: $after) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          group {
            id
            fullPath
            visibility
          }
        }
      }
    }
  }
`;

/** Fifty score 203 of gitlab.com's complexity limit of 250, and sixty 243. Measured 2026-10-27. */
export const GROUP_BATCH = 50;

export const groupsByPathQuery = (count: number): string => {
  const asked = Array.from({ length: count }, (_, at) => at);

  return gql`
    query GroupsByPath(${asked.map((at) => `$fullPath${at}: ID!`).join(', ')}) {
      ${asked.map((at) => `group${at}: group(fullPath: $fullPath${at}) { id fullPath visibility }`).join('\n')}
    }
  `;
};

export interface GroupNode {
  id: string;
  fullPath: string;
  visibility: 'public' | 'internal' | 'private';
}

export interface GroupMembership {
  group: GroupNode;
}

export interface UserGroupsResponse {
  user: {
    groupMemberships: Connection<GroupMembership>;
  };
}

export type GroupsByPath = Record<`group${number}`, GroupNode | null>;

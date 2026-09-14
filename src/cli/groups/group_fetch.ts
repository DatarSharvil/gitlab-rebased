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
          id
          group {
            id
            fullPath
            visibility
            parent {
              id
              fullPath
              visibility
            }
          }
        }
      }
    }
  }
`;

export interface GroupNode {
  id: string;
  fullPath: string;
  visibility: 'public' | 'private';
}

export interface GroupMembership {
  id: string;
  group: GroupNode & {
    parent?: GroupNode;
  };
}

export interface UserGroupsResponse {
  user: {
    groupMemberships: Connection<GroupMembership>;
  };
}

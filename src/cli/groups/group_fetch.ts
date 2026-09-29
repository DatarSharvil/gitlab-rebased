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
            fullPath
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
  group: {
    fullPath: string;
  };
}

export interface UserGroupsResponse {
  user: {
    groupMemberships: Connection<GroupMembership>;
  };
}

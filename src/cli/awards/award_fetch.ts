import { gql } from 'graphql-request';
import type { Connection } from '../client';

export interface AwardNode {
  createdAt: string;
  showOnProfile: boolean;
  achievement: {
    name: string;
    description: string | null;
    avatarUrl: string | null;
    namespace: { fullPath: string; visibility: string | null } | null;
  };
}

export interface UserAwardsResponse {
  user: { userAchievements: Connection<AwardNode> | null } | null;
}

export const userAwardsQuery = gql`
  query UserAwards($username: String!, $after: String) {
    user(username: $username) {
      userAchievements(first: 100, after: $after) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          createdAt
          showOnProfile
          achievement {
            name
            description
            avatarUrl
            namespace {
              fullPath
              visibility
            }
          }
        }
      }
    }
  }
`;

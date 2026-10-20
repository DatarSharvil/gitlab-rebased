export const userDetailsQuery = `
  query Users($usernames: [String!]!) {
    users(usernames: $usernames, first: 100) {
      pageInfo {
        hasNextPage
      }
      nodes {
        bio
        avatarUrl
        createdAt
        username
        groupCount
        jobTitle
        organization
      }
    }
  }
`;

export interface Profile {
  bio: string | null;
  avatarUrl: string | null;
  createdAt: string;
  username: string;
  groupCount: number;
  jobTitle: string | null;
  organization: string | null;
}

export interface UserDetailsResponse {
  users: { pageInfo: { hasNextPage: boolean }; nodes: Profile[] };
}

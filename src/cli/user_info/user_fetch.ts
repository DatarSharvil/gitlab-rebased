interface GitLabUserDetails {
  user: {
    id: string;
    username: string;
    name: string;
    avatarUrl: string;
    webUrl: string;
    createdAt: string;
    bio: string;
  };
}

const userProfileQuery = `
  query UserProfile($username: String!) {
    user(username: $username) {
      id
      username
      name
      avatarUrl
      webUrl
      createdAt
      bio
    }
  }
`;

export type { GitLabUserDetails };
export { userProfileQuery };

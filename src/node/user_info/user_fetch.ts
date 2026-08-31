interface GitLabUserDetails {
  user: {
    username: string;
    name: string;
    avatarUrl: string;
    webUrl: string;
    createdAt: string;
    bio: string;
  };
}

const query = `
  query UserProfile($username: String!) {
    user(username: $username) {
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
export { query };

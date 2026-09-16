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

const query = `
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
export { query };

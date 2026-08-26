interface GitLabUserDetails {
    user: {
        id: string;
        username: string;
        name: string;
        publicEmail: string;
        state: string;
        avatarUrl: string;
        webUrl: string;
        createdAt: string;
        bot: boolean;
        location: string;
        bio: string;
        jobTitle: string;
        organization: string;
        status: {
            emoji: string;
            message: string;
            messageHtml: string;
        };
        pronouns: string;
        projectMemberships: {
            nodes: {
                accessLevel: {
                    stringValue: "OWNER" | "MAINTAINER" | "DEVELOPER" | "ACCESS_LEVEL_UNKNOWN";
                };
                project: {
                    name: string;
                    fullPath: string;
                    visibility: "public" | "private";
                    id: string;
                    statistics?: {
                        commitCount: number | null;
                    };
                    group?: {
                        name: string;
                        fullPath: string;
                        visibility?: "public" | "private";
                        id: string;
                    };
                };
            }[];
        };
    };
}

const query = `
  query($username: String!) {
    user(username: $username) {
      id
      username
      name
      publicEmail
      state
      avatarUrl
      webUrl
      createdAt
      bot
      location
      bio
      jobTitle
      organization
      status {
        emoji
        message
        messageHtml
      }
      pronouns
      projectMemberships {
        nodes {
          accessLevel {
            stringValue
          }
          project {
            name
            fullPath
            visibility
            id
            statistics {
              commitCount
            }
            group {
              name
              fullPath
              visibility
              id
            }
          }
        }
      }
    }
  }
`;

export type { GitLabUserDetails };
export { query };

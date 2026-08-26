import { z } from "zod";

export const userDetailsQuery = `
  query Users($usernames: [String!]!) {
    users(usernames: $usernames) {
      nodes {
        bio
        avatarUrl
        createdAt
        starredProjects {
          nodes {
            id
            name
            fullPath
            visibility
            group {
              id
              fullPath
              visibility
            }
          }
        }
        username
        groupCount
        webPath
        jobTitle
        organization
      }
    }
  }
`;

export const userDetailsSchema = z.object({
    users: z.object({
        nodes: z.array(
            z.object({
                bio: z.string().nullable(),
                avatarUrl: z.string(),
                createdAt: z.string(),
                starredProjects: z.object({
                    nodes: z.array(
                        z.object({
                            id: z.string(),
                            name: z.string(),
                            fullPath: z.string(),
                            visibility: z.string(),
                            group: z
                                .object({
                                    id: z.string(),
                                    fullPath: z.string(),
                                    visibility: z.string(),
                                })
                                .nullable(),
                        }),
                    ),
                }),
                username: z.string(),
                groupCount: z.number(),
                webPath: z.string(),
                jobTitle: z.string().nullable(),
                organization: z.string().nullable(),
            }),
        ),
    }),
});

export type UserDetailsResponse = z.infer<typeof userDetailsSchema>;

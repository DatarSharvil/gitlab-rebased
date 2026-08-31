import { z } from 'zod';

export const userDetailsQuery = `
  query Users($usernames: [String!]!) {
    users(usernames: $usernames) {
      nodes {
        bio
        avatarUrl
        createdAt
        starredProjects {
          nodes {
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
        avatarUrl: z.string().nullable(),
        createdAt: z.string(),
        starredProjects: z.object({
          nodes: z.array(
            z.object({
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
        jobTitle: z.string().nullable(),
        organization: z.string().nullable(),
      }),
    ),
  }),
});

export type UserDetailsResponse = z.infer<typeof userDetailsSchema>;

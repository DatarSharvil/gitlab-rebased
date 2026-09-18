import { z } from 'zod';

/** `starredProjects` is walked rather than bounded, because a collaborator can star thousands. */
export const userDetailsQuery = `
  query Users($usernames: [String!]!, $after: String) {
    users(usernames: $usernames, first: 100) {
      pageInfo {
        hasNextPage
      }
      nodes {
        bio
        avatarUrl
        createdAt
        starredProjects(first: 100, after: $after) {
          pageInfo {
            hasNextPage
            endCursor
          }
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
        jobTitle
        organization
      }
    }
  }
`;

const starredProjectSchema = z.object({
  // Not published: the batched verdict lookup takes ids — `projects(ids:)` takes a list, `project(fullPath:)` one.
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
});

export type StarredProject = z.infer<typeof starredProjectSchema>;

const userDetailsSchema = z.object({
  users: z.object({
    pageInfo: z.object({ hasNextPage: z.boolean() }),
    nodes: z.array(
      z.object({
        bio: z.string().nullable(),
        avatarUrl: z.string().nullable(),
        createdAt: z.string(),
        starredProjects: z.object({
          pageInfo: z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullable() }),
          nodes: z.array(starredProjectSchema),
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

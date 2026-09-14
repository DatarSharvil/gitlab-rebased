import { z } from 'zod';

/**
 * Profiles by the batch, and each profile's stars on the way past.
 *
 * `users` is bounded by the list of names it is given, so a page holds it as long as a batch is
 * shorter than one — and `pageInfo` is there to say so if that ever stops being true.
 *
 * `starredProjects` has no such bound: a collaborator can star thousands, and the hundred a page
 * holds is nowhere near a limit anybody would notice hitting. So it is walked, and `$after` is
 * what walks it — null for the batch, and the cursor of a page that promised more for the one
 * profile the walk goes back for. The same document either way: a continuation names one user,
 * and re-reading a profile field it already has costs a field rather than a request.
 */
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
  // Nothing published reads this. It is here because the run has to take a verdict on every star
  // before it publishes any of them, and the lookup that verdict needs is batchable by id and not
  // by path: `projects(ids:)` takes a list where `project(fullPath:)` takes one project.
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

export const userDetailsSchema = z.object({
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

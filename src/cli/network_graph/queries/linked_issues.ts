import { z } from 'zod';

/**
 * Not strict: this is an incoming boundary, and `/links` returns the whole issue entity, which
 * gains fields with GitLab releases. Only the three the filter reads are declared.
 */
export const linkedIssuesResponseSchema = z.array(
  z.object({
    id: z.number(),
    issue_type: z.string(),
    link_type: z.string(),
  }),
);

export type LinkedIssue = z.infer<typeof linkedIssuesResponseSchema>[number];

/**
 * REST rather than GraphQL because `Issue.linkedWorkItems` resolves every node to `null` for a
 * fine-grained token — the connection's element type carries no granular authorization, so no
 * selection of it survives, not even `linkType` alone. This route answers both token classes
 * identically and hands back the issue id rather than a work item id that has to be rewritten
 * into one.
 *
 * It also takes no page, which is why no bound is stated here: one issue in the recording
 * `src/cli/testing/world.ts` is calibrated from answered with 55 links, and a route serving twenty
 * unasked could not have.
 */
export const linkedIssuesUrl = (instanceUrl: string, projectId: number, issueIid: string): string =>
  `${instanceUrl}/api/v4/projects/${projectId}/issues/${issueIid}/links`;

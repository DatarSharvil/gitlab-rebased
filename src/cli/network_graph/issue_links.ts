import { z } from 'zod';
import type { LinkedWorkItemNode } from './queries/linked_issues';

/** Not strict: `/links` returns the whole issue entity, which gains fields with GitLab releases. */
export const linkedIssuesResponseSchema = z.array(
  z.object({
    id: z.number(),
    issue_type: z.string(),
    link_type: z.string(),
  }),
);

/** One link off an issue, in the shape the REST route answers and the GraphQL one is read into. */
export type LinkedIssue = z.infer<typeof linkedIssuesResponseSchema>[number];

/** `Issue.linkedWorkItems` nulls every node for a granular token: `LinkedWorkItemType` authorizes none (2026-09-14). */
export const linkedIssuesUrl = (instanceUrl: string, projectId: number, issueIid: string): string =>
  `${instanceUrl}/api/v4/projects/${projectId}/issues/${issueIid}/links`;

/** The GraphQL node read into the shape the REST route answers, so the graph takes either route alike. */
export const linkFromWorkItem = (node: LinkedWorkItemNode | null): LinkedIssue | undefined => {
  // `work_items` is a view over `issues` and shares its key space, so only the tail carries over.
  const id = Number(node?.workItem?.id.split('/').pop());
  // A node the token may not read arrives as `null`: the graph draws no edge to an end it could not see.
  if (!node?.workItem || !Number.isFinite(id)) {
    return undefined;
  }

  // The filter keeps `issue` and nothing else, which `Issue` lower cases to and no other name does.
  return { id, issue_type: node.workItem.workItemType.name.toLowerCase(), link_type: node.linkType };
};

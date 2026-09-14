import { gql } from 'graphql-request';
import { z } from 'zod';
import { CONNECTION_PAGE } from '../../client';
import type { Bounded } from '../../truncation';
import { ISSUE_BATCH } from './project_issue_epic';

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
 * One request per issue, which is what a granular token is left with, and the one statement of why
 * every other site here points back at: `Issue.linkedWorkItems` resolves every node to `null` for
 * one. The connection's element type, `LinkedWorkItemType`, declares no `authorize_granular_token`,
 * and a type declaring none denies a granular token by design rather than by omission, so no
 * selection of it survives — not even `linkType` alone. Measured against gitlab.com on 2026-09-14,
 * and unchanged since the note this replaces.
 *
 * This route takes no page, which is why no bound is stated here: one issue in the recording
 * `src/cli/testing/world.ts` is calibrated from answered with 55 links, and a route serving twenty
 * unasked could not have.
 */
export const linkedIssuesUrl = (instanceUrl: string, projectId: number, issueIid: string): string =>
  `${instanceUrl}/api/v4/projects/${projectId}/issues/${issueIid}/links`;

export type LinkedWorkItemsQuery = {
  projectFullPath: string;
  iids: string[];
};

export interface LinkedWorkItemNode {
  linkType: string;
  workItem: { id: string; workItemType: { name: string } } | null;
}

export interface IssueLinkedWorkItems {
  id: string;
  linkedWorkItems: Bounded<LinkedWorkItemNode | null> | null;
}

export interface LinkedWorkItemsResponse {
  project: { issues?: Bounded<IssueLinkedWorkItems> | null } | null;
}

/**
 * The same links, a project's issues at a time, for a run whose token the connection answers.
 *
 * Both connections are bounded rather than walked: the outer one by the iids it is handed, the
 * inner one by a hundred, against the 55 links the most-linked issue in the recording answered
 * with. Which is a bound the route above does not have, so it is the one place the two can
 * disagree — and the `pageInfo` on each is what says when they do. Nothing here reads it:
 * `GitLabApiClient.fetchGql` records every bounded connection that came back over its bound, off
 * the shape of the answer, because a reader is exactly what an overflowed bound has none of.
 */
export const linkedWorkItemsQuery = gql`
  query IssueLinkedWorkItems($projectFullPath: ID!, $iids: [String!]) {
    project(fullPath: $projectFullPath) {
      issues(iids: $iids, first: ${ISSUE_BATCH}) {
        pageInfo {
          hasNextPage
        }
        nodes {
          id
          linkedWorkItems(first: ${CONNECTION_PAGE}) {
            pageInfo {
              hasNextPage
            }
            nodes {
              linkType
              workItem {
                id
                workItemType {
                  name
                }
              }
            }
          }
        }
      }
    }
  }
`;

/**
 * The connection's node in the shape the REST route answers with, which is where the filter that
 * reads both of them lives. A work item id is the issue id — `work_items` is a view over `issues`,
 * and the two share one key space — so only its tail carries over.
 *
 * Lower casing is the whole of the translation the type name needs, rather than a general inverse
 * of the REST spelling: the filter keeps `issue` and nothing else, `Issue` lower cases to it, and
 * no other name does. `Key Result` comes back as `key result` rather than as `key_result`, and is
 * dropped either way.
 *
 * A node the token may not read arrives as `null` rather than as an absence, and drops out here:
 * the graph draws no edge to something it was not allowed to see the other end of.
 */
export const linkFromWorkItem = (node: LinkedWorkItemNode | null): LinkedIssue | undefined => {
  const id = Number(node?.workItem?.id.split('/').pop());
  if (!node?.workItem || !Number.isFinite(id)) {
    return undefined;
  }

  return { id, issue_type: node.workItem.workItemType.name.toLowerCase(), link_type: node.linkType };
};

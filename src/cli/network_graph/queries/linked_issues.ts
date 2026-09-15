import { gql } from 'graphql-request';
import { z } from 'zod';
import { ISSUE_BATCH } from '../../batching';
import { CONNECTION_PAGE } from '../../client';
import type { Bounded } from '../../truncation';

/** Not strict: `/links` returns the whole issue entity, which gains fields with GitLab releases. */
export const linkedIssuesResponseSchema = z.array(
  z.object({
    id: z.number(),
    issue_type: z.string(),
    link_type: z.string(),
  }),
);

export type LinkedIssue = z.infer<typeof linkedIssuesResponseSchema>[number];

/**
 * `Issue.linkedWorkItems` nulls every node for a granular token: `LinkedWorkItemType` authorizes none (2026-09-14).
 * No bound is stated because this route takes no page: one issue in the recording answered with 55 links.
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
 * Both connections are bounded, the inner one by a page against the recording's most-linked issue at 55.
 * Nothing here reads the `pageInfo`: `fetchGql` records an overflowed bound off the shape of the answer.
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

import { gql } from 'graphql-request';
import { CONNECTION_PAGE } from '../../client';
import { ISSUE_BATCH } from '../../run/batching';
import type { Bounded } from '../../run/truncation';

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

/** The inner connection is bounded by a page, against the recording's most-linked issue at 55 links. */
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

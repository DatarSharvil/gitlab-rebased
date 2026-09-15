import { gql } from 'graphql-request';
import { CONNECTION_PAGE, type Connection } from '../../client';

/** Nothing besides: the `.strict()` node schemas in `shared/networkGraphSchema.ts` publish no more than this. */
const RELATED_MERGE_REQUEST = gql`
  fragment RelatedMergeRequest on MergeRequest {
    id
    title
    webUrl
    project {
      id
      fullPath
      visibility
      group {
        fullPath
      }
    }
  }
`;

interface RelatedMergeRequest {
  id: string;
  title: string;
  webUrl: string;
  project: {
    id: string;
    fullPath: string;
    visibility: 'public' | 'private';
    group?: {
      fullPath: string;
    };
  };
}

interface IssueRelatedMergeRequests {
  id: string;
  iid: string;
  title: string;
  webUrl: string;
  confidential: boolean;
  relatedMergeRequests: Connection<RelatedMergeRequest>;
}

interface IssueToMRsResponse {
  project: {
    issue?: IssueRelatedMergeRequests | null;
  } | null;
}

interface IssueToMRsQuery {
  fullPath: string;
  iid: string;
}

/**
 * One document for page and continuation: `$after` is all it adds, and re-reading costs a field, not a request.
 * `Issue.relatedMergeRequests` resolves once per document, aliases included, so a page of iids is refused (#161).
 */
export const query = gql`
  ${RELATED_MERGE_REQUEST}

  query IssueToMRs($fullPath: ID!, $iid: String!, $after: String) {
    project(fullPath: $fullPath) {
      issue(iid: $iid) {
        id
        iid
        title
        webUrl
        confidential
        relatedMergeRequests(first: ${CONNECTION_PAGE}, after: $after) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            ...RelatedMergeRequest
          }
        }
      }
    }
  }
`;

export type { IssueRelatedMergeRequests, IssueToMRsQuery, IssueToMRsResponse, RelatedMergeRequest };

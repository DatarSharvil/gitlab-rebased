import { gql } from 'graphql-request';
import { CONNECTION_PAGE, type Connection } from '../../client';

/**
 * One merge request an issue names.
 *
 * What the graph writes back about it, and nothing besides. It selected the author and a page of
 * reviewers until !199, neither of which the `.strict()` node schemas in
 * `shared/networkGraphSchema.ts` will publish.
 */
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

/**
 * One issue's answer: the iid it was asked for by, what the graph publishes about it, and a page of
 * the merge requests it names.
 */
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
 * The merge requests one issue names, and the rest of them for an issue that named more than a
 * page: the same document either way, because `$after` is all the continuation adds and re-reading
 * the issue's own fields costs a field rather than a request.
 *
 * One issue per request, which is the field's limit rather than a batch left on the table.
 * `Issue.relatedMergeRequests` is resolved once per document however the document asks it —
 * GitLab answers the first call and refuses every one after it — so the page of iids
 * `projectIssueEpic` and `IssueLinkedWorkItems` ask the same issues by is not available here, and
 * aliases fare no better. !199 asked a hundred at a time and no instance would serve it (#161).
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

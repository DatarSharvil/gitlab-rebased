import { gql } from 'graphql-request';
import { CONNECTION_PAGE, type Connection } from '../../client';
import type { Bounded } from '../../truncation';
import { ISSUE_BATCH } from './project_issue_epic';

/**
 * One merge request an issue names, shared between the batch below and the continuation that walks
 * one issue's connection on past its first page — off one fragment, because a field added to the
 * page and not to the continuation is a walk whose later pages come back short.
 *
 * What the graph writes back about a merge request, and nothing besides. It selected the author and
 * a page of reviewers until this batch, neither of which the `.strict()` node schemas in
 * `shared/networkGraphSchema.ts` will publish: a selection one request carries a hundred issues'
 * worth of is the wrong place to keep a field nothing reads.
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
 * One issue on the batch's answer: the iid it was asked for by, what the graph publishes about it,
 * and the first page of the merge requests it names.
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
    issues?: Bounded<IssueRelatedMergeRequests> | null;
  } | null;
}

interface IssueToMRsQuery {
  fullPath: string;
  iids: string[];
}

/**
 * The merge requests a project's issues name, a page of iids at a time. `projectIssueEpic` and
 * `IssueLinkedWorkItems` ask the same way about the same issues, and the 166 issues of the
 * reference run stop costing 166 requests.
 *
 * The cursor cannot be a variable of this query. One document has one `$after` and this one carries
 * a hundred issues' connections, so the same cursor would be applied to all of them. The first page
 * rides along, and only an issue that overflowed it is asked again — through the continuation
 * below, which is what `completeConnection` is for.
 *
 * The outer connection is bounded rather than walked, by the iids it is handed, and says so with a
 * `pageInfo`: a batch cut wrong is a line in the job log rather than issues silently drawn no
 * edges.
 */
export const query = gql`
  ${RELATED_MERGE_REQUEST}

  query IssueToMRs($fullPath: ID!, $iids: [String!]) {
    project(fullPath: $fullPath) {
      issues(iids: $iids, first: ${ISSUE_BATCH}) {
        pageInfo {
          hasNextPage
        }
        nodes {
          id
          iid
          title
          webUrl
          confidential
          relatedMergeRequests(first: ${CONNECTION_PAGE}) {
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
  }
`;

interface RelatedMergeRequestsQuery {
  fullPath: string;
  iid: string;
}

/**
 * An issue the token cannot read is left out of the connection above rather than nulled, so this
 * is only ever reached for an issue the batch answered for — and the root stays nullable because
 * a permission can be withdrawn between the two requests.
 */
interface RelatedMergeRequestsResponse {
  project: {
    issue: {
      relatedMergeRequests: Connection<RelatedMergeRequest>;
    } | null;
  } | null;
}

/** The rest of one issue's merge requests, for the issue whose first page promised more. */
export const relatedMergeRequestsQuery = gql`
  ${RELATED_MERGE_REQUEST}

  query IssueRelatedMergeRequests($fullPath: ID!, $iid: String!, $after: String) {
    project(fullPath: $fullPath) {
      issue(iid: $iid) {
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

export type {
  IssueRelatedMergeRequests,
  IssueToMRsQuery,
  IssueToMRsResponse,
  RelatedMergeRequest,
  RelatedMergeRequestsQuery,
  RelatedMergeRequestsResponse,
};

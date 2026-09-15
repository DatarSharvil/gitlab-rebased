import { gql } from 'graphql-request';
import type { RunCapabilities } from '~/shared/capabilities';
import { CONNECTION_PAGE, type Connection } from '../client';
import type { Bounded } from '../truncation';
import type { MergeRequestVariant } from './merge_request_variants';

/** `diffStats` is `[DiffStats!]`: a token that cannot read the element fails the page, not just the field. */
const mergeRequestDetailsFragment = (capabilities: RunCapabilities): string => gql`
  fragment MergeRequestDetails on MergeRequest {
    reviewers(first: 100) {
      pageInfo {
        hasNextPage
      }
      nodes {
        username
      }
    }
    id
    iid
    title
    webUrl
    createdAt
    mergedAt
    commitCount
    ${
      capabilities.diffStats
        ? `diffStats {
      additions
      deletions
      path
    }`
        : ''
    }
    project {
      name
      visibility
      fullPath
      id
      group {
        fullPath
        id
        visibility
      }
    }
    author {
      username
    }
  }
`;

export const mergeRequestsQuery = (variant: MergeRequestVariant, capabilities: RunCapabilities): string => gql`
  ${mergeRequestDetailsFragment(capabilities)}

  query ${variant.mrType}MergeRequests($username: String!, $startDate: Time!, $endDate: Time!, $after: String) {
    user(username: $username) {
      ${variant.connection}(mergedAfter: $startDate, mergedBefore: $endDate, first: 100, after: $after) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          ...MergeRequestDetails
        }
      }
    }
  }
`;

/** Cut to query complexity, not page size: this batch scores 118 of gitlab.com's 250. Measured 2026-09-14. */
export const MERGE_REQUEST_BATCH = 25;

/** One fragment per connection: GitLab refuses a document that defines a fragment it does not use. */
const COMMENTED_BY = gql`
  fragment CommentedBy on Note {
    internal
    author {
      username
      name
    }
  }
`;

const COMMITTED_BY = gql`
  fragment CommittedBy on Commit {
    author {
      username
    }
  }
`;

/** Rides on a connection the batch pays for anyway, so the CI panel costs no request of its own. */
const PIPELINE_TOTALS = gql`
  fragment PipelineTotals on Pipeline {
    duration
    status
    totalJobs
    failedJobsCount
  }
`;

/**
 * `@include` narrows a redacted record: what it cannot publish is left off, not fetched and discarded.
 * The cursors cannot be variables: one `$after` per connection per document, and this carries 25 of each.
 * The outer connection is bounded by the iids it is handed; its `pageInfo` is what reports a batch cut wrong.
 */
export const mergeRequestActivityQuery = gql`
  ${COMMENTED_BY}
  ${COMMITTED_BY}
  ${PIPELINE_TOTALS}

  query GetMRActivity(
    $fullPath: ID!
    $iids: [String!]!
    $withNotes: Boolean!
    $withCommits: Boolean!
    $withPipelines: Boolean!
  ) {
    project(fullPath: $fullPath) {
      mergeRequests(iids: $iids, first: ${MERGE_REQUEST_BATCH}) {
        pageInfo {
          hasNextPage
        }
        nodes {
          iid
          notes(filter: ONLY_COMMENTS, first: ${CONNECTION_PAGE}) @include(if: $withNotes) {
            pageInfo {
              hasNextPage
              endCursor
            }
            nodes {
              ...CommentedBy
            }
          }
          commits(first: ${CONNECTION_PAGE}) @include(if: $withCommits) {
            pageInfo {
              hasNextPage
              endCursor
            }
            nodes {
              ...CommittedBy
            }
          }
          pipelines(first: ${CONNECTION_PAGE}) @include(if: $withPipelines) {
            pageInfo {
              hasNextPage
              endCursor
            }
            nodes {
              ...PipelineTotals
            }
          }
        }
      }
    }
  }
`;

/* One document per connection: one carrying all three would ask for the two a record had finished. */

const mergeRequestCommentsQuery = gql`
  ${COMMENTED_BY}

  query MRComments($fullPath: ID!, $iid: String!, $after: String) {
    project(fullPath: $fullPath) {
      mergeRequest(iid: $iid) {
        notes(filter: ONLY_COMMENTS, first: ${CONNECTION_PAGE}, after: $after) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            ...CommentedBy
          }
        }
      }
    }
  }
`;

const mergeRequestCommitsQuery = gql`
  ${COMMITTED_BY}

  query MRCommits($fullPath: ID!, $iid: String!, $after: String) {
    project(fullPath: $fullPath) {
      mergeRequest(iid: $iid) {
        commits(first: ${CONNECTION_PAGE}, after: $after) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            ...CommittedBy
          }
        }
      }
    }
  }
`;

const mergeRequestPipelinesQuery = gql`
  ${PIPELINE_TOTALS}

  query MRPipelines($fullPath: ID!, $iid: String!, $after: String) {
    project(fullPath: $fullPath) {
      mergeRequest(iid: $iid) {
        pipelines(first: ${CONNECTION_PAGE}, after: $after) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            ...PipelineTotals
          }
        }
      }
    }
  }
`;

/** The pair rather than either alone: a continuation matched with the wrong selector asks for page one forever. */
export interface ActivityLeg<TResponse, TNode> {
  readonly query: string;
  readonly select: (response: TResponse) => Connection<TNode> | null | undefined;
}

export const MERGE_REQUEST_ACTIVITY = {
  notes: { query: mergeRequestCommentsQuery, select: (response: MRCommentsResponse) => response.project?.mergeRequest?.notes } satisfies ActivityLeg<MRCommentsResponse, MRNote>, // prettier-ignore
  commits: { query: mergeRequestCommitsQuery, select: (response: MRCommitsResponse) => response.project?.mergeRequest?.commits } satisfies ActivityLeg<MRCommitsResponse, MRCommit>, // prettier-ignore
  pipelines: { query: mergeRequestPipelinesQuery, select: (response: MRPipelinesResponse) => response.project?.mergeRequest?.pipelines } satisfies ActivityLeg<MRPipelinesResponse, MRPipeline>, // prettier-ignore
};

/** How many of a project's merge requests one label query asks about, well under a page. */
export const LABEL_BATCH = 10;

/** Both connections are bounded by what they ask for; the `pageInfo` is what reports a bound cut wrong. */
export const additionalMRInfoQuery = gql`
  query GetMRDetails($fullPath: ID!, $iids: [String!]!) {
    project(fullPath: $fullPath) {
      mergeRequests(iids: $iids, first: 100) {
        pageInfo {
          hasNextPage
        }
        nodes {
          iid
          labels(first: 100) {
            pageInfo {
              hasNextPage
            }
            nodes {
              title
              color
            }
          }
          milestone {
            title
          }
        }
      }
    }
  }
`;

export interface DiffStats {
  additions: number;
  deletions: number;
  path: string;
}

export interface MRNote {
  internal: boolean;
  author?: {
    username: string | null;
    name: string | null;
  };
}

export interface MRCommit {
  author?: {
    username: string | null;
  };
}

export interface MRPipeline {
  /** Nullable, as most `Int`s are: a pipeline still running reports none, 7 of 525 on the recording. */
  duration: number | null;
  /** `PipelineStatusEnum`, so `SUCCESS` rather than `success`. */
  status: string;
  /** Counts the trigger and bridge jobs too, about 2% above the per-pipeline job lists. */
  totalJobs: number;
  failedJobsCount: number;
}

export interface FetchedMergeRequest {
  id: string;
  iid: string;
  title: string;
  webUrl: string;
  createdAt: string;
  mergedAt: string | null;
  /** The merge request's own total, so the commits walk is only for the record that publishes each author. */
  commitCount: number | null;
  /** Selected only when the run can read it, so absent here and empty everywhere downstream. */
  diffStats?: DiffStats[];
  project: {
    name: string;
    visibility: 'public' | 'private';
    fullPath: string;
    id: string;
    group?: {
      fullPath: string;
      id: string;
      visibility: 'public' | 'private';
    };
  };
  author: {
    username: string;
  };
  reviewers: Bounded<{ username: string }>;
  notes?: {
    nodes: MRNote[];
  };
  commits?: {
    nodes: MRCommit[];
  };
  pipelines?: {
    nodes: MRPipeline[];
  };
}

/** The ETL has filled the omitted diff, so every reader past that point iterates rather than tests. */
export interface MergeRequest extends FetchedMergeRequest {
  diffStats: DiffStats[];
}

/** Optional because `@include(if: false)` leaves the field off, which is what tells narrowed from empty. */
export interface MergeRequestActivity {
  iid: string;
  notes?: Connection<MRNote>;
  commits?: Connection<MRCommit>;
  pipelines?: Connection<MRPipeline>;
}

/** `project` resolves `null` for a project outside the token's reach — a clean `200`, no `errors` beside it. */
export interface MergeRequestActivityResponse {
  project: {
    mergeRequests: Bounded<MergeRequestActivity>;
  } | null;
}

/* A merge request the token cannot read nulls the same two roots, and the walk refuses rather than
   answering short. */

export interface MRCommentsResponse {
  project: { mergeRequest: { notes: Connection<MRNote> } | null } | null;
}

export interface MRCommitsResponse {
  project: { mergeRequest: { commits: Connection<MRCommit> } | null } | null;
}

export interface MRPipelinesResponse {
  project: { mergeRequest: { pipelines: Connection<MRPipeline> } | null } | null;
}

export interface AdditionalMRInfo {
  labels: Bounded<{ title: string; color: string }>;
  milestone?: {
    title: string;
  };
}

export interface AdditionalMRInfoResponse {
  project: {
    mergeRequests: Bounded<AdditionalMRInfo & { iid: string }>;
  } | null;
}

export interface GitLabMRs {
  user: Record<string, Connection<FetchedMergeRequest>>;
}

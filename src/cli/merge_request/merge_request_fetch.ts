import { gql } from 'graphql-request';
import type { RunCapabilities } from '~/shared/capabilities';
import { CONNECTION_PAGE, type Connection } from '../client';
import { MERGE_REQUEST_BATCH } from '../run/batching';
import type { Bounded } from '../run/truncation';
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

  query ${variant.mrType}MergeRequests($username: String!, $startDate: Time!, $endDate: Time!, $first: Int!, $after: String) {
    user(username: $username) {
      ${variant.connection}(mergedAfter: $startDate, mergedBefore: $endDate, first: $first, after: $after) {
        count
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

/** One fragment per connection: GitLab refuses a document that defines a fragment it does not use. */
const COMMENTED_BY = gql`
  fragment CommentedBy on Note {
    internal
    author {
      username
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

const PIPELINE_TOTALS = gql`
  fragment PipelineTotals on Pipeline {
    duration
    status
    totalJobs
    failedJobsCount
  }
`;

/** `null` where the token cannot read the project's CI, whose pipelines then answer as none. */
const CI_READABLE = 'jobs { __typename }';

const TRACKING = gql`
  fragment Tracking on MergeRequest {
    milestone {
      title
    }
    labels(first: 100) @include(if: $published) {
      pageInfo {
        hasNextPage
      }
      nodes {
        title
      }
    }
  }
`;

export const mergeRequestActivityQuery = gql`
  ${TRACKING}
  ${COMMENTED_BY}
  ${COMMITTED_BY}
  ${PIPELINE_TOTALS}

  query GetMRActivity($fullPath: ID!, $iids: [String!]!, $published: Boolean!) {
    project(fullPath: $fullPath) {
      ${CI_READABLE}
      mergeRequests(iids: $iids, first: ${MERGE_REQUEST_BATCH}) {
        pageInfo {
          hasNextPage
        }
        nodes {
          iid
          ...Tracking
          notes(filter: ONLY_COMMENTS, first: ${CONNECTION_PAGE}) @include(if: $published) {
            pageInfo {
              hasNextPage
              endCursor
            }
            nodes {
              ...CommentedBy
            }
          }
          commits(first: ${CONNECTION_PAGE}) @include(if: $published) {
            pageInfo {
              hasNextPage
              endCursor
            }
            nodes {
              ...CommittedBy
            }
          }
          pipelines(first: ${CONNECTION_PAGE}) {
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

const mergeRequestCommentsQuery = gql`
  ${COMMENTED_BY}

  query MRComments($fullPath: ID!, $iid: String!, $first: Int!, $after: String) {
    project(fullPath: $fullPath) {
      mergeRequest(iid: $iid) {
        notes(filter: ONLY_COMMENTS, first: $first, after: $after) {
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

  query MRCommits($fullPath: ID!, $iid: String!, $first: Int!, $after: String) {
    project(fullPath: $fullPath) {
      mergeRequest(iid: $iid) {
        commits(first: $first, after: $after) {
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

  query MRPipelines($fullPath: ID!, $iid: String!, $first: Int!, $after: String) {
    project(fullPath: $fullPath) {
      mergeRequest(iid: $iid) {
        pipelines(first: $first, after: $after) {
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

export interface ActivityLeg<TResponse, TNode> {
  readonly query: string;
  readonly select: (response: TResponse) => Connection<TNode> | null | undefined;
}

export const MERGE_REQUEST_ACTIVITY = {
  notes: {
    query: mergeRequestCommentsQuery,
    select: (response: MRCommentsResponse) => response.project?.mergeRequest?.notes,
  } satisfies ActivityLeg<MRCommentsResponse, MRNote>,
  commits: {
    query: mergeRequestCommitsQuery,
    select: (response: MRCommitsResponse) => response.project?.mergeRequest?.commits,
  } satisfies ActivityLeg<MRCommitsResponse, MRCommit>,
  pipelines: {
    query: mergeRequestPipelinesQuery,
    select: (response: MRPipelinesResponse) => response.project?.mergeRequest?.pipelines,
  } satisfies ActivityLeg<MRPipelinesResponse, MRPipeline>,
};

export const mergeRequestTrackingQuery = gql`
  ${TRACKING}

  query MRTracking($fullPath: ID!, $iid: String!, $published: Boolean!) {
    project(fullPath: $fullPath) {
      ${CI_READABLE}
      mergeRequest(iid: $iid) {
        ...Tracking
      }
    }
  }
`;

export interface DiffStats {
  additions: number;
  deletions: number;
  path: string;
}

interface MRNote {
  internal: boolean;
  author?: {
    username: string | null;
  };
}

interface MRCommit {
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
  commitCount: number | null;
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
  labels?: Bounded<{ title: string }>;
  milestone?: { title: string } | null;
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

export interface MergeRequest extends FetchedMergeRequest {
  diffStats: DiffStats[];
}

/** Optional because `@include(if: false)` leaves the field off, which is what tells narrowed from empty. */
export interface MergeRequestActivity extends MergeRequestTracking {
  iid: string;
  notes?: Connection<MRNote>;
  commits?: Connection<MRCommit>;
  /** `null` for a merge request whose source project was deleted. */
  pipelines?: Connection<MRPipeline> | null;
}

export interface MergeRequestActivityResponse {
  project: {
    jobs: object | null;
    mergeRequests: Bounded<MergeRequestActivity>;
  } | null;
}

interface MRCommentsResponse {
  project: { mergeRequest: { notes: Connection<MRNote> } | null } | null;
}

interface MRCommitsResponse {
  project: { mergeRequest: { commits: Connection<MRCommit> } | null } | null;
}

interface MRPipelinesResponse {
  project: { mergeRequest: { pipelines: Connection<MRPipeline> } | null } | null;
}

type MergeRequestTracking = Pick<FetchedMergeRequest, 'labels' | 'milestone'>;

export interface MergeRequestTrackingResponse {
  project: { jobs: object | null; mergeRequest: MergeRequestTracking | null } | null;
}

export interface GitLabMRs {
  user: Record<string, Connection<FetchedMergeRequest>>;
}

import { gql } from 'graphql-request';
import { z } from 'zod';
import type { RunCapabilities } from '../../shared/capabilities';
import type { Connection } from '../client';
import type { MergeRequestVariant } from './merge_request_variants';

/**
 * `diffStats` is `[DiffStats!]`, so a token that may not read the element type does not get a
 * null back: the non-null element propagates and GitLab answers `200` with a field error, which
 * fails the whole page rather than the one field. Asking only when the run can read it is the
 * only way the query survives.
 */
const mergeRequestDetailsFragment = (capabilities: RunCapabilities): string => gql`
  fragment MergeRequestDetails on MergeRequest {
    reviewers {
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

export const mergeRequestNotesQuery = gql`
  query GetMRNotes($fullPath: ID!, $iid: String!, $after: String) {
    project(fullPath: $fullPath) {
      mergeRequest(iid: $iid) {
        notes(filter: ONLY_COMMENTS, first: 100, after: $after) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            internal
            author {
              username
              name
            }
          }
        }
      }
    }
  }
`;

export const mergeRequestCommitsQuery = gql`
  query GetMRCommits($fullPath: ID!, $iid: String!, $after: String) {
    project(fullPath: $fullPath) {
      mergeRequest(iid: $iid) {
        commits(first: 100, after: $after) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            author {
              username
            }
          }
        }
      }
    }
  }
`;

export const mergeRequestPipelinesQuery = gql`
  query GetMRPipelines($fullPath: ID!, $iid: String!, $after: String) {
    project(fullPath: $fullPath) {
      mergeRequest(iid: $iid) {
        pipelines(first: 100, after: $after) {
          pageInfo {
            hasNextPage
            endCursor
          }
          nodes {
            id
            duration
            coverage
            project {
              fullPath
            }
          }
        }
      }
    }
  }
`;

export const additionalMRInfoQuery = gql`
  query GetMRDetails($fullPath: ID!, $iids: [String!]!) {
    project(fullPath: $fullPath) {
      mergeRequests(iids: $iids) {
        nodes {
          iid
          labels {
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

export interface MRJob {
  duration: number;
  status: string;
}

export interface FetchedMRPipeline {
  id: string;
  duration: number;
  coverage: number;
  // A merge request from a fork runs its pipelines in the fork, so the jobs are not under the
  // project the merge request was opened against.
  project: { fullPath: string } | null;
}

/** A pipeline the ETL has attached its jobs to, which arrive over REST rather than with it. */
export interface MRPipeline extends FetchedMRPipeline {
  jobs: {
    nodes: MRJob[];
  };
}

/**
 * REST rather than the `jobs` connection: a granular token has every `CiJob` filtered out of it,
 * silently and with no error, so the connection answers zero jobs where a legacy token answers
 * hundreds. Not strict — a job carries far more than the two fields the statistics read.
 */
export const pipelineJobsSchema = z.array(
  z.object({
    duration: z.number().nullable(),
    status: z.string(),
  }),
);

/**
 * The page is walked rather than taken, because this endpoint paginates and a busy pipeline
 * exceeds one page — 322 jobs on one measured. The `jobs` connection this replaced took GitLab's
 * default hundred with no cursor, so every job past the hundredth has been missing from these
 * statistics for as long as they have existed.
 */
export const JOBS_PER_PAGE = 100;

export const pipelineJobsUrl = (instanceUrl: string, projectPath: string, pipelineId: number, page: number): string =>
  `${instanceUrl}/api/v4/projects/${encodeURIComponent(projectPath)}/pipelines/${pipelineId}/jobs` +
  `?per_page=${JOBS_PER_PAGE}&page=${page}`;

export interface FetchedMergeRequest {
  id: string;
  iid: string;
  title: string;
  webUrl: string;
  createdAt: string;
  mergedAt: string | null;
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
  reviewers: {
    nodes: {
      username: string;
    }[];
  };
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

/**
 * A merge request the ETL has filled the omitted diff on, so every reader past that one point
 * iterates a list rather than testing for one.
 */
export interface MergeRequest extends FetchedMergeRequest {
  diffStats: DiffStats[];
}

/**
 * `project` resolves `null` for a project outside the token's reach — a clean `200` with no
 * `errors` entry beside it — so the nullability is what stands in for the error there is none of.
 */
export interface MergeRequestNotesResponse {
  project: {
    mergeRequest: {
      notes: {
        pageInfo: {
          hasNextPage: boolean;
          endCursor: string;
        };
        nodes: MRNote[];
      };
    } | null;
  } | null;
}

export interface MergeRequestCommitsResponse {
  project: {
    mergeRequest: {
      commits: {
        pageInfo: {
          hasNextPage: boolean;
          endCursor: string;
        };
        nodes: MRCommit[];
      };
    } | null;
  } | null;
}

export interface MergeRequestPipelinesResponse {
  project: {
    mergeRequest: {
      pipelines: {
        pageInfo: {
          hasNextPage: boolean;
          endCursor: string;
        };
        nodes: FetchedMRPipeline[];
      };
    } | null;
  } | null;
}

export interface AdditionalMRInfo {
  labels: {
    nodes: {
      title: string;
      color: string;
    }[];
  };
  milestone?: {
    title: string;
  };
}

export interface AdditionalMRInfoResponse {
  project: {
    mergeRequests: {
      nodes: (AdditionalMRInfo & { iid: string })[];
    };
  } | null;
}

export interface GitLabMRs {
  user: Record<string, Connection<FetchedMergeRequest>>;
}

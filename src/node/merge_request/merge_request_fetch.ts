import { gql } from 'graphql-request';
import type { RunCapabilities } from '../../shared/capabilities';
import type { Connection } from '../client';

/**
 * `diffStats` is `[DiffStats!]`, so a token that may not read the element type does not get a
 * null back: the non-null element propagates and GitLab answers `200` with a field error, which
 * fails the whole page rather than the one field. Asking only when the run can read it is the
 * only way the query survives.
 */
export const mergeRequestDetailsFragment = (capabilities: RunCapabilities): string => gql`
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
            duration
            coverage
            jobs {
              nodes {
                duration
                status
              }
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

export interface MRPipeline {
  duration: number;
  coverage: number;
  jobs: {
    nodes: MRJob[];
  };
}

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
    };
  };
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
    };
  };
}

export interface MergeRequestPipelinesResponse {
  project: {
    mergeRequest: {
      pipelines: {
        pageInfo: {
          hasNextPage: boolean;
          endCursor: string;
        };
        nodes: MRPipeline[];
      };
    };
  };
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
  };
}

export interface GitLabMRs {
  user: Record<string, Connection<FetchedMergeRequest>>;
}

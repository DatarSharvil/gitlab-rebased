import { gql } from 'graphql-request';
import { z } from 'zod';
import type { RunCapabilities } from '~/shared/capabilities';
import type { Connection, ConnectionLegs } from '../client';
import type { Bounded } from '../truncation';
import type { MergeRequestVariant } from './merge_request_variants';

/**
 * `diffStats` is `[DiffStats!]`, so a token that may not read the element type does not get a
 * null back: the non-null element propagates and GitLab answers `200` with a field error, which
 * fails the whole page rather than the one field. Asking only when the run can read it is the
 * only way the query survives.
 */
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

/**
 * The three connections a merge request's statistics are folded from, off the one root all three
 * addressed when they were three queries. Each carries its own cursor and its own `@include`, so a
 * round asks for a page of whichever connections still have one: a merge request whose comments,
 * commits and pipelines each fit in a page costs one request rather than three.
 *
 * `@include` is also how a redacted merge request is narrowed. It publishes its pipeline totals and
 * nothing the other two fill, so they are left off the query rather than fetched and discarded —
 * which no longer saves a round trip, because the pipelines still need one, but does save the
 * server the work and the run the response.
 *
 * gitlab.com scores this at 53 of its complexity limit of 250 with all three selected, and 27 with
 * the pipelines alone, so the budget a field added here spends is not the one to worry about.
 */
export const mergeRequestActivityQuery = gql`
  query GetMRActivity(
    $fullPath: ID!
    $iid: String!
    $withNotes: Boolean!
    $withCommits: Boolean!
    $withPipelines: Boolean!
    $notesAfter: String
    $commitsAfter: String
    $pipelinesAfter: String
  ) {
    project(fullPath: $fullPath) {
      mergeRequest(iid: $iid) {
        notes(filter: ONLY_COMMENTS, first: 100, after: $notesAfter) @include(if: $withNotes) {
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
        commits(first: 100, after: $commitsAfter) @include(if: $withCommits) {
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
        pipelines(first: 100, after: $pipelinesAfter) @include(if: $withPipelines) {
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

/**
 * Which two variables drive each connection of the query above, and where its page lands in the
 * answer. Beside the query rather than at the call site because they are that query's own
 * vocabulary: a variable renamed in one and not the other is a walk that asks for page one forever.
 */
export const MERGE_REQUEST_ACTIVITY = {
  notes: { includeVariable: 'withNotes', cursorVariable: 'notesAfter', select: (mr: MergeRequestActivity) => mr.notes },
  commits: { includeVariable: 'withCommits', cursorVariable: 'commitsAfter', select: (mr: MergeRequestActivity) => mr.commits }, // prettier-ignore
  pipelines: { includeVariable: 'withPipelines', cursorVariable: 'pipelinesAfter', select: (mr: MergeRequestActivity) => mr.pipelines }, // prettier-ignore
} satisfies ConnectionLegs<MergeRequestActivity>;

/**
 * Both connections here are bounded rather than walked. The outer one is bounded by the list of
 * iids it is given, which is a batch well under a page; the inner one by a merge request carrying
 * fewer labels than a page holds. Each says so with a `pageInfo`, so a bound that turns out to be
 * wrong is a line in the job log rather than labels missing from the report.
 */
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
  /**
   * The merge request's own total, which is why the walk below is only ever made for the record
   * that publishes who made each one.
   */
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

/**
 * A merge request the ETL has filled the omitted diff on, so every reader past that one point
 * iterates a list rather than testing for one.
 */
export interface MergeRequest extends FetchedMergeRequest {
  diffStats: DiffStats[];
}

/** Each connection is optional because an `@include(if: false)` leaves its field off the answer. */
export interface MergeRequestActivity {
  notes?: Connection<MRNote>;
  commits?: Connection<MRCommit>;
  pipelines?: Connection<FetchedMRPipeline>;
}

/**
 * `project` resolves `null` for a project outside the token's reach — a clean `200` with no
 * `errors` entry beside it — so the nullability is what stands in for the error there is none of.
 */
export interface MergeRequestActivityResponse {
  project: {
    mergeRequest: MergeRequestActivity | null;
  } | null;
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

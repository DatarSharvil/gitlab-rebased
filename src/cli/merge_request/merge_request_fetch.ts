import { gql } from 'graphql-request';
import type { RunCapabilities } from '~/shared/capabilities';
import { CONNECTION_PAGE, type Connection } from '../client';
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
 * How many of a project's merge requests one activity request asks about. Cut to GitLab's query
 * complexity rather than to the page, which is what every other batch here is bounded by: three
 * connections of a hundred nodes cost about 2.6 points per merge request, and gitlab.com refused
 * the document outright at 75 of them — 251 against a limit of 250. Measured 2026-09-14; this
 * batch scores 118, and that headroom is what a field added to any of the three spends.
 *
 * The answer scales with the batch as well as the score does: about 255 nodes at the rates
 * `src/cli/testing/world.ts` records, and 7500 for 25 records that each fill all three pages.
 */
export const MERGE_REQUEST_BATCH = 25;

/**
 * What each connection's nodes carry, shared between the batch below and the continuation that
 * walks one record's connection on past its first page — off one fragment, because a field added
 * to the page and not to the continuation is a walk whose later pages come back short.
 *
 * One constant per connection rather than one holding all three: GitLab refuses a document that
 * defines a fragment it does not use, and each continuation uses exactly one of them.
 */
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

/**
 * Every field here rides on a connection the run pays for anyway, so the CI panel costs no request
 * of its own. The job totals were a REST walk over every pipeline until #149, which is a third of a
 * run's requests for two numbers the pipeline reports itself.
 */
const PIPELINE_TOTALS = gql`
  fragment PipelineTotals on Pipeline {
    duration
    status
    totalJobs
    failedJobsCount
  }
`;

/**
 * The three connections a merge request's statistics are folded from, a project's merge requests at
 * a time. `GetMRDetails` below asks a project for its merge requests by iid for labels and
 * milestones; this asks the same way, and the 186 merge requests of the reference run stop costing
 * 186 requests.
 *
 * `@include` is how a redacted merge request is narrowed. It publishes its pipeline totals and
 * nothing the other two fill, so they are left off the query rather than fetched and discarded.
 * The flags are per request, so a project holding records of both dispositions is one request per
 * disposition — which every project in the reference run is one of, because a verdict is taken on a
 * project and a group and every merge request in a project shares both.
 *
 * The cursors cannot be variables of this query. One document has one `$after` per connection and
 * this one carries twenty-five of each, so the same cursor would be applied to all of them. The
 * first page rides along on the batch, and only a record that overflowed one is asked again —
 * through the three continuations below, which is what `completeConnection` is for.
 *
 * The outer connection is bounded rather than walked, by the iids it is handed. It says so with a
 * `pageInfo`, so a batch cut wrong is a line in the job log rather than merge requests silently
 * counted at zero.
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

/* The rest of one connection of one merge request, for the record whose first page promised more.
   One document per connection, because a document that carried all three would ask for the two a
   record had finished as well as the one it had not. */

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

/**
 * One connection of the batch continued: the document that asks for the rest of it, and where that
 * document's page lands in the answer. The pair rather than either alone, because a continuation
 * matched with the wrong selector is a walk that asks for page one forever.
 */
export interface ActivityLeg<TResponse, TNode> {
  readonly query: string;
  readonly select: (response: TResponse) => Connection<TNode> | null | undefined;
}

/**
 * The three of them, beside the queries rather than at the call site because they are those
 * queries' own vocabulary.
 */
export const MERGE_REQUEST_ACTIVITY = {
  notes: { query: mergeRequestCommentsQuery, select: (response: MRCommentsResponse) => response.project?.mergeRequest?.notes } satisfies ActivityLeg<MRCommentsResponse, MRNote>, // prettier-ignore
  commits: { query: mergeRequestCommitsQuery, select: (response: MRCommitsResponse) => response.project?.mergeRequest?.commits } satisfies ActivityLeg<MRCommitsResponse, MRCommit>, // prettier-ignore
  pipelines: { query: mergeRequestPipelinesQuery, select: (response: MRPipelinesResponse) => response.project?.mergeRequest?.pipelines } satisfies ActivityLeg<MRPipelinesResponse, MRPipeline>, // prettier-ignore
};

/** How many of a project's merge requests one label query asks about, well under a page. */
export const LABEL_BATCH = 10;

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

export interface MRPipeline {
  /** Nullable, as most `Int`s are: a pipeline still running reports none, 7 of 525 on the recording. */
  duration: number | null;
  /** `PipelineStatusEnum`, so `SUCCESS` rather than the REST spelling the job walk answered with. */
  status: string;
  /**
   * `Int!` both, unlike the duration beside them. They count the trigger and bridge jobs the REST
   * walk could not see, so they read about 2% above what it did and never below.
   */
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

/**
 * One merge request on the batch's answer: the iid it was asked for by, and the first page of each
 * connection the batch selected. Each connection is optional because an `@include(if: false)`
 * leaves its field off the answer, which is what tells a narrower selection from an empty one.
 */
export interface MergeRequestActivity {
  iid: string;
  notes?: Connection<MRNote>;
  commits?: Connection<MRCommit>;
  pipelines?: Connection<MRPipeline>;
}

/**
 * `project` resolves `null` for a project outside the token's reach — a clean `200` with no
 * `errors` entry beside it — so the nullability is what stands in for the error there is none of.
 */
export interface MergeRequestActivityResponse {
  project: {
    mergeRequests: Bounded<MergeRequestActivity>;
  } | null;
}

/* What each continuation answers with. A merge request the token cannot read nulls the same two
   roots the batch does, and a connection the run is no longer allowed to read leaves the walk to
   refuse rather than answering it short. */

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

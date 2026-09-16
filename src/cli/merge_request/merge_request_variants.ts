import type { PublishedFile } from '../published_data';

/** Narrowed off the site's own list, so a variant cannot name a file the site is not built from. */
type MergeRequestFile = Extract<PublishedFile, `${string}_merge_requests`>;

export interface MergeRequestVariant {
  /** The published record set, which `network_graph_etl` and `user_details_etl` take back off the run. */
  file: MergeRequestFile;
  /** Names the GraphQL operation, and is carried onto every public record the variant publishes. */
  mrType: 'Authored' | 'Reviewed' | 'Assigned';
  connection: string;
}

export const ASSIGNED_MRS: MergeRequestVariant = {
  file: 'assigned_merge_requests',
  mrType: 'Assigned',
  connection: 'assignedMergeRequests',
};

export const REVIEWED_MRS: MergeRequestVariant = {
  file: 'reviewed_merge_requests',
  mrType: 'Reviewed',
  connection: 'reviewRequestedMergeRequests',
};

export const AUTHORED_MRS: MergeRequestVariant = {
  file: 'authored_merge_requests',
  mrType: 'Authored',
  connection: 'authoredMergeRequests',
};

export const MERGE_REQUEST_VARIANTS: MergeRequestVariant[] = [ASSIGNED_MRS, REVIEWED_MRS, AUTHORED_MRS];

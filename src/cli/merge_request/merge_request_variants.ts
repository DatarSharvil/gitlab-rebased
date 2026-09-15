export interface MergeRequestVariant {
  /** The published file, which `network_graph_etl` and `user_details_etl` read back off disk. */
  file: string;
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

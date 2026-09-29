import type { PublishedFile } from '../published_data';

type MergeRequestFile = Extract<PublishedFile, `${string}_merge_requests`>;

export interface MergeRequestVariant {
  file: MergeRequestFile;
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

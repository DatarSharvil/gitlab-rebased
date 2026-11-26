import type { PublishedFile } from '../published_files';

type MergeRequestFile = Extract<PublishedFile, `${string}_merge_requests`>;

export interface MergeRequestVariant {
  file: MergeRequestFile;
  mrType: 'Authored' | 'Reviewed' | 'Assigned';
  connection: string;
  takes: readonly ('probed_capabilities' | 'contributions')[];
}

export const ASSIGNED_MRS: MergeRequestVariant = {
  file: 'assigned_merge_requests',
  mrType: 'Assigned',
  connection: 'assignedMergeRequests',
  takes: ['probed_capabilities'],
};

export const REVIEWED_MRS: MergeRequestVariant = {
  file: 'reviewed_merge_requests',
  mrType: 'Reviewed',
  connection: 'reviewRequestedMergeRequests',
  takes: ['probed_capabilities', 'contributions'],
};

export const AUTHORED_MRS: MergeRequestVariant = {
  file: 'authored_merge_requests',
  mrType: 'Authored',
  connection: 'authoredMergeRequests',
  takes: ['probed_capabilities'],
};

export const MERGE_REQUEST_VARIANTS: MergeRequestVariant[] = [ASSIGNED_MRS, REVIEWED_MRS, AUTHORED_MRS];

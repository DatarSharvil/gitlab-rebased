import type { PublishedData } from '~/cli/published_data';
import type { InteractionSources } from '../social/interactions';
import { fields } from './fields';
import { publicMergeRequestFamilies } from './mergeRequestFamilies';
import { itemised } from './population';

const LISTED = ['webUrl', 'title', 'authorUsername', 'mergedAt', 'totalLinesAdded', 'totalLinesDeleted'] as const;

export const socialNetworkSources = (data: PublishedData): InteractionSources => ({
  publicAuthoredMergeRequests: fields(
    itemised(data.authored_merge_requests),
    'projectFullPath',
    'commentCounts',
    'reviewerUsernames',
  ),
  publicReviewedMergeRequests: fields(
    itemised(data.reviewed_merge_requests),
    'projectFullPath',
    'commentCounts',
    'authorUsername',
  ),
  publicIssueRecords: fields(itemised(data.issues), 'projectFullPath', 'commentCounts'),
  publicEpicRecords: fields(itemised(data.epics), 'groupFullPath', 'commentCounts'),
});

export const mrCollaboratorSources = (data: PublishedData) =>
  publicMergeRequestFamilies(data, 'commitCounts', ...LISTED);

export const reviewCollaborationSources = (data: PublishedData) => ({
  publicReviewedMergeRequests: fields(
    itemised(data.reviewed_merge_requests),
    'commitCounts',
    'projectId',
    'projectName',
    'projectFullPath',
    ...LISTED,
  ),
});

export const socialData = (report: PublishedData) => ({
  userInfo: report.user_info,
  capabilities: report.run_capabilities,
  userDetails: report.user_details,
  network: socialNetworkSources(report),
  collaborators: mrCollaboratorSources(report),
  reviewCollaborations: reviewCollaborationSources(report),
});

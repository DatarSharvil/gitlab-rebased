import type { PublishedData } from '~/cli/published_data';
import type { InteractionSources } from '../social/interactions';
import { fields } from './fields';
import { publicMergeRequestFamilies } from './mergeRequestFamilies';
import { itemised } from './population';

// An island's props are serialised into the page, so the fields selected here are the fields published.
// Every reading here is itemised: a collaborator is content, which a private record does not carry.

const LISTED = ['webUrl', 'title', 'authorUsername', 'mergedAt', 'totalLinesAdded', 'totalLinesDeleted'] as const;

// Named `...Records`, not `publicIssues`/`publicEpics`: `src/rules/bucket_reads.test.ts` forbids that.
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

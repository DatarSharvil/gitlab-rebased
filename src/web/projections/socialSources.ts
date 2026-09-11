import type { PublishedData } from '~/cli/published_data';
import type { InteractionSources } from '../social/interactions';
import { fields } from './fields';
import { publicMergeRequestFamilies } from './mergeRequestFamilies';
import { itemised } from './population';

/**
 * What each island on the social page is handed, projected out of the published data.
 *
 * An island's props are serialised into the page, so the fields a page selects here are the fields
 * it publishes. Every projection below is the field list of one reading, and a figure that starts
 * reading another field is a change to this file rather than a silently wider page.
 *
 * Every reading here is itemised, so the public bucket alone: a collaborator is content, and a
 * private record carries none of it.
 */

/** What `MergeRequestList` renders of a merge request, which the two collaborator islands nest. */
const LISTED = ['webUrl', 'title', 'authorUsername', 'mergedAt', 'totalLinesAdded', 'totalLinesDeleted'] as const;

/**
 * Who commented where, and who reviewed whose work. The issue and epic records are spelled
 * `publicIssueRecords` and `publicEpicRecords` rather than after their buckets: `publicIssues` and
 * `publicEpics` are what a bucket read off a family is called, and `src/rules/bucket_reads.test.ts`
 * forbids that spelling everywhere so it cannot come back.
 */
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

/** Who committed to whose merge requests, over the three families the island switches between. */
export const mrCollaboratorSources = (data: PublishedData) =>
  publicMergeRequestFamilies(data, 'commitCounts', ...LISTED);

/** The same collaborators, grouped by the project the review happened in. */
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

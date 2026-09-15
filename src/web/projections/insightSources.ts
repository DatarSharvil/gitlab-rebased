import type { PublishedData } from '~/cli/published_data';
import type { ActivitySources } from '../figures/activity';
import type { MergeRequestDurationSource } from '../figures/mergeRequestDurations';
import { fields } from './fields';
import { epicFields, issueFields, itemised, mergeRequestFields, population } from './population';

// An island's props are serialised into the page, so the fields selected here are the fields published.

export const activitySources = (data: PublishedData): ActivitySources => ({
  authoredMergeRequests: mergeRequestFields(data.authored_merge_requests, { shared: ['createdAt', 'mergedAt'] }),
  reviewedMergeRequests: mergeRequestFields(data.reviewed_merge_requests, { shared: ['createdAt'] }),
  issues: issueFields(data.issues, { shared: ['createdAt', 'closedAt'] }),
  epics: epicFields(data.epics, { shared: ['createdAt', 'closedAt'] }),
});

// A count, not a bucket: a bucket handed over for its length publishes every record in it.
export const mergeSpeedSources = (
  data: PublishedData,
): { authoredMergeRequests: MergeRequestDurationSource; reviewsGiven: number } => ({
  authoredMergeRequests: mergeRequestFields(data.authored_merge_requests, { shared: ['createdAt', 'mergedAt'] }),
  reviewsGiven: population(data.reviewed_merge_requests).length,
});

// Itemised: a collaborator is an identity, so only the public bucket may be read from.
export const collaborationSources = (data: PublishedData) => ({
  publicAuthoredMergeRequests: fields(
    itemised(data.authored_merge_requests),
    'reviewerUsernames',
    'commitCounts',
    'commentCounts',
  ),
  publicReviewedMergeRequests: fields(itemised(data.reviewed_merge_requests), 'authorUsername'),
  username: data.user_info.username,
});

// Itemised: a diff's path is content.
export const languageSources = (data: PublishedData) => ({
  publicAuthoredMergeRequests: fields(itemised(data.authored_merge_requests), 'diffStats'),
});

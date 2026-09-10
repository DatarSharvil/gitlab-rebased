import type { PublishedData } from '../node/published_data';
import type { ActivitySources } from './activityDays';
import { fields } from './fields';
import type { MergeRequestDurationSource } from './mergeRequestDurations';
import { epicFields, issueFields, itemised, mergeRequestFields, population } from './population';

/**
 * What each insight island on the overview page is handed, projected out of the published data.
 *
 * An island's props are serialised into the page, so the fields a page selects here are the fields
 * it publishes. Every projection below is the field list of one reading, and a figure that starts
 * reading another field is a change to this file rather than a silently wider page.
 */

/** The timestamps a day's activity is weighed by, read by four of the islands. */
export const activitySources = (data: PublishedData): ActivitySources => ({
  authoredMergeRequests: mergeRequestFields(data.authored_merge_requests, { shared: ['createdAt', 'mergedAt'] }),
  reviewedMergeRequests: mergeRequestFields(data.reviewed_merge_requests, { shared: ['createdAt'] }),
  issues: issueFields(data.issues, { shared: ['createdAt', 'closedAt'] }),
  epics: epicFields(data.epics, { shared: ['createdAt', 'closedAt'] }),
});

/** Merge requests by the month they opened and merged in, issues and epics by the month they closed. */
export const momentumSources = (data: PublishedData) => ({
  authoredMergeRequests: mergeRequestFields(data.authored_merge_requests, { shared: ['createdAt', 'mergedAt'] }),
  issues: issueFields(data.issues, { shared: ['closedAt'] }),
  epics: epicFields(data.epics, { shared: ['closedAt'] }),
});

/**
 * The durations the gauge is over, and the number of reviews given beside it. A count, not a
 * bucket: the gauge reads no field of a reviewed merge request, and a bucket handed over for its
 * length publishes every record in it.
 */
export const mergeSpeedSources = (
  data: PublishedData,
): { authoredMergeRequests: MergeRequestDurationSource; reviewsGiven: number } => ({
  authoredMergeRequests: mergeRequestFields(data.authored_merge_requests, { shared: ['createdAt', 'mergedAt'] }),
  reviewsGiven: population(data.reviewed_merge_requests).length,
});

/**
 * Who the reader worked with. Itemised, so the public bucket alone: a collaborator is content, and
 * the private bucket has no reader here to publish it for.
 */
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

/** The paths a language is read off, itemised for the same reason. */
export const languageSources = (data: PublishedData) => ({
  publicAuthoredMergeRequests: fields(itemised(data.authored_merge_requests), 'diffStats'),
});

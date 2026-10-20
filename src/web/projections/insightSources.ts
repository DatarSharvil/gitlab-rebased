import type { PublishedData } from '~/cli/published_data';
import type { ActivitySources } from '../figures/activity';
import type { MergeRequestDurationSource } from '../figures/mergeRequestDurations';
import { fields } from './fields';
import { contributionsOf, epicFields, issueFields, itemised, mergeRequestFields, population } from './population';

export const activitySources = (data: PublishedData): ActivitySources => ({
  authoredMergeRequests: mergeRequestFields(data.authored_merge_requests, { shared: ['createdAt', 'mergedAt'] }),
  reviewedMergeRequests: mergeRequestFields(data.reviewed_merge_requests, { shared: ['createdAt'] }),
  issues: issueFields(data.issues, { shared: ['createdAt', 'closedAt'] }),
  epics: epicFields(data.epics, { shared: ['createdAt', 'closedAt'] }),
  contributions: contributionsOf(data),
});

export const mergeSpeedSources = (
  data: PublishedData,
): { authoredMergeRequests: MergeRequestDurationSource; reviewsGiven: number } => ({
  authoredMergeRequests: mergeRequestFields(data.authored_merge_requests, { shared: ['createdAt', 'mergedAt'] }),
  reviewsGiven: population(data.reviewed_merge_requests).length,
});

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

export const languageSources = (data: PublishedData) => ({
  publicAuthoredMergeRequests: fields(itemised(data.authored_merge_requests), 'diffStats'),
});

export const overviewData = (report: PublishedData) => ({
  userInfo: report.user_info,
  capabilities: report.run_capabilities,
  activity: activitySources(report),
  mergeSpeed: mergeSpeedSources(report),
  collaboration: collaborationSources(report),
  languages: languageSources(report),
});

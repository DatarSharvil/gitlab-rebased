import type { z } from 'zod';
import type { mergeRequestsSchema } from '~/cli/merge_request/merge_request_bucketing';
import type { PublishedData } from '~/cli/published_data';
import type { InteractionSources } from '../dashboard/people/interactions';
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

const mergeRequestStatFields = (family: PublishedData['assigned_merge_requests']) =>
  mergeRequestFields(family, {
    shared: [
      'private',
      'projectId',
      'mergedAt',
      'mergeDurationSeconds',
      'totalLinesAdded',
      'totalLinesDeleted',
      'commitCount',
    ], // biome-ignore format: the field list reads as one list
    publicOnly: ['milestone', 'projectName', 'title', 'webUrl', 'authorUsername'],
  });

export const mergeRequestStatSources = (data: PublishedData) => ({
  assignedMergeRequests: mergeRequestStatFields(data.assigned_merge_requests),
  authoredMergeRequests: mergeRequestStatFields(data.authored_merge_requests),
  reviewedMergeRequests: mergeRequestStatFields(data.reviewed_merge_requests),
});

const trendFields = (family: PublishedData['assigned_merge_requests']) =>
  mergeRequestFields(family, {
    shared: ['createdAt', 'mergedAt', 'milestone', 'totalLinesAdded', 'totalLinesDeleted'],
    publicOnly: ['title', 'webUrl', 'authorUsername'],
  });

export const mergeRequestTrendSources = (data: PublishedData) => ({
  assignedMRs: trendFields(data.assigned_merge_requests),
  authoredMRs: trendFields(data.authored_merge_requests),
  reviewedMRs: trendFields(data.reviewed_merge_requests),
});

export const mergeSpeedSources = (
  data: PublishedData,
): { authoredMergeRequests: MergeRequestDurationSource; reviewsGiven: number } => ({
  authoredMergeRequests: mergeRequestFields(data.authored_merge_requests, { shared: ['createdAt', 'mergedAt'] }),
  reviewsGiven: population(data.reviewed_merge_requests).length,
});

export const issueEpicStatSources = (data: PublishedData) => ({
  issues: issueFields(data.issues, {
    shared: [
      'issueTypes',
      'private',
      'createdAt',
      'weight',
      'milestone',
      'commentCount',
      'state',
      'hasBlockingIssues',
      'projectId',
    ], // biome-ignore format: the field list reads as one list
    publicOnly: ['projectFullPath', 'labels', 'id', 'title', 'webUrl', 'authorUsername'],
  }),
  epics: epicFields(data.epics, {
    shared: ['epicTypes', 'private', 'createdAt', 'commentCount', 'state', 'groupId'],
    publicOnly: ['groupFullPath', 'labels', 'title', 'webUrl', 'id'],
  }),
});

export const issueEpicTrendSources = (data: PublishedData) => ({
  issues: issueFields(data.issues, {
    shared: ['issueTypes', 'createdAt', 'commentCount', 'milestone', 'weight'],
    publicOnly: ['title', 'webUrl', 'authorUsername'],
  }),
  epics: epicFields(data.epics, {
    shared: ['epicTypes', 'createdAt', 'commentCount'],
    publicOnly: ['title', 'webUrl'],
  }),
});

const ciFields = (family: PublishedData['assigned_merge_requests']) =>
  mergeRequestFields(family, {
    shared: ['pipelineCount', 'pipelineDuration', 'jobCount', 'failedJobCount', 'pipelineStatusCounts'],
    publicOnly: ['projectFullPath'],
  });

export const ciSources = (data: PublishedData) => ({
  assignedMRs: ciFields(data.assigned_merge_requests),
  authoredMRs: ciFields(data.authored_merge_requests),
  reviewedMRs: ciFields(data.reviewed_merge_requests),
});

type PublicMergeRequest = z.infer<typeof mergeRequestsSchema>['publicMergeRequests'][number];

const publicMergeRequestFamilies = <Key extends keyof PublicMergeRequest>(data: PublishedData, ...keys: Key[]) => ({
  publicAssignedMergeRequests: fields(itemised(data.assigned_merge_requests), ...keys),
  publicAuthoredMergeRequests: fields(itemised(data.authored_merge_requests), ...keys),
  publicReviewedMergeRequests: fields(itemised(data.reviewed_merge_requests), ...keys),
});

export const diffSources = (data: PublishedData) => publicMergeRequestFamilies(data, 'projectFullPath', 'diffStats');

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
  publicMergeRequestFamilies(
    data,
    'commitCounts',
    'webUrl',
    'title',
    'authorUsername',
    'mergedAt',
    'totalLinesAdded',
    'totalLinesDeleted',
  );

export const dashboardData = (report: PublishedData) => ({
  userInfo: report.user_info,
  capabilities: report.run_capabilities,
  userDetails: report.user_details,
  activity: activitySources(report),
  mergeRequestStats: mergeRequestStatSources(report),
  mergeRequestTrends: mergeRequestTrendSources(report),
  mergeSpeed: mergeSpeedSources(report),
  issueEpicStats: issueEpicStatSources(report),
  issueEpicTrends: issueEpicTrendSources(report),
  ci: ciSources(report),
  diffs: diffSources(report),
  network: socialNetworkSources(report),
  collaborators: mrCollaboratorSources(report),
});

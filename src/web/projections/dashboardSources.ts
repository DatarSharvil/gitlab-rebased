import type { z } from 'zod';
import type { mergeRequestsSchema } from '~/cli/merge_request/merge_request_bucketing';
import type { PublishedData } from '~/cli/published_files';
import type { InteractionSources } from '../dashboard/people/interactions';
import type { AwardSources } from '../figures/achievements';
import type { ActivitySources } from '../figures/activity';
import type { MergeRequestDurationSource } from '../figures/mergeRequestDurations';
import { fields } from './fields';
import {
  awardFields,
  awardsOf,
  contributionsOf,
  epicFields,
  issueFields,
  itemised,
  mergeRequestFields,
  population,
} from './population';
import { storySources } from './storySources';

export const activitySources = (data: PublishedData): ActivitySources => ({
  authoredMergeRequests: mergeRequestFields(data.authored_merge_requests, { shared: ['createdAt', 'mergedAt'] }),
  reviewedMergeRequests: mergeRequestFields(data.reviewed_merge_requests, { shared: ['createdAt'] }),
  issues: issueFields(data.issues, { shared: ['createdAt', 'closedAt'] }),
  epics: epicFields(data.epics, { shared: ['createdAt', 'closedAt'] }),
  contributions: contributionsOf(data),
});

const MERGE_REQUEST_STAT_FIELDS = [
  'private',
  'projectId',
  'mergedAt',
  'milestone',
  'totalLinesAdded',
  'totalLinesDeleted',
] as const; // biome-ignore format: the field list reads as one list

export const mergeRequestStatSources = (data: PublishedData) => ({
  authoredMergeRequests: mergeRequestFields(data.authored_merge_requests, {
    shared: [...MERGE_REQUEST_STAT_FIELDS, 'createdAt', 'commitCount'],
    publicOnly: ['title', 'webUrl', 'commentCounts'],
  }),
  reviewedMergeRequests: mergeRequestFields(data.reviewed_merge_requests, {
    shared: [...MERGE_REQUEST_STAT_FIELDS],
    publicOnly: ['title', 'webUrl'],
  }),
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
    publicOnly: ['labels', 'title', 'webUrl'],
  }),
  epics: epicFields(data.epics, {
    shared: ['epicTypes', 'private', 'createdAt', 'commentCount', 'state', 'groupId'],
    publicOnly: ['labels', 'title', 'webUrl'],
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
    'title',
    'webUrl',
    'projectFullPath',
    'commentCounts',
    'reviewerUsernames',
  ),
  publicReviewedMergeRequests: fields(
    itemised(data.reviewed_merge_requests),
    'title',
    'webUrl',
    'projectFullPath',
    'commentCounts',
    'authorUsername',
  ),
  publicIssueRecords: fields(itemised(data.issues), 'title', 'webUrl', 'projectFullPath', 'commentCounts'),
  publicEpicRecords: fields(itemised(data.epics), 'title', 'webUrl', 'groupFullPath', 'commentCounts'),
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

export const achievementSources = (data: PublishedData): AwardSources | undefined => {
  const awards = awardsOf(data);

  return (
    awards &&
    awardFields(awards, { shared: ['createdAt'], publicOnly: ['name', 'description', 'avatarUrl', 'groupFullPath'] })
  );
};

export const dashboardData = (report: PublishedData) => ({
  userInfo: report.user_info,
  capabilities: report.run_capabilities,
  story: storySources(report),
  activity: activitySources(report),
  mergeRequestStats: mergeRequestStatSources(report),
  mergeSpeed: mergeSpeedSources(report),
  issueEpicStats: issueEpicStatSources(report),
  ci: ciSources(report),
  diffs: diffSources(report),
  network: socialNetworkSources(report),
  collaborators: mrCollaboratorSources(report),
  achievements: achievementSources(report),
});

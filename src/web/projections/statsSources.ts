import type { PublishedData } from '~/cli/published_data';
import { epicFields, issueFields, mergeRequestFields } from './population';

const cycleTimeMergeRequestFields = (family: PublishedData['assigned_merge_requests']) =>
  mergeRequestFields(family, {
    shared: ['private', 'createdAt', 'mergedAt'],
    publicOnly: ['title', 'webUrl', 'projectName', 'authorUsername', 'reviewerUsernames', 'labels'],
  });

export const mergeRequestCycleTimeSources = (data: PublishedData) => ({
  assignedMergeRequests: cycleTimeMergeRequestFields(data.assigned_merge_requests),
  authoredMergeRequests: cycleTimeMergeRequestFields(data.authored_merge_requests),
  reviewedMergeRequests: cycleTimeMergeRequestFields(data.reviewed_merge_requests),
});

const statsFields = (family: PublishedData['assigned_merge_requests']) =>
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
  assignedMergeRequests: statsFields(data.assigned_merge_requests),
  authoredMergeRequests: statsFields(data.authored_merge_requests),
  reviewedMergeRequests: statsFields(data.reviewed_merge_requests),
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

export const itemCycleTimeSources = (data: PublishedData) => ({
  issues: issueFields(data.issues, {
    shared: ['private', 'createdAt', 'closedAt', 'state', 'weight', 'hasEpic'],
    publicOnly: ['title', 'webUrl', 'projectName'],
  }),
  epics: epicFields(data.epics, {
    shared: ['private', 'createdAt', 'closedAt', 'state'],
    publicOnly: ['title', 'webUrl'],
  }),
});

export const statsData = (report: PublishedData) => ({
  userInfo: report.user_info,
  capabilities: report.run_capabilities,
  mergeRequestCycleTime: mergeRequestCycleTimeSources(report),
  itemCycleTime: itemCycleTimeSources(report),
  mergeRequestTrends: mergeRequestTrendSources(report),
  mergeRequestStats: mergeRequestStatSources(report),
  issueEpicTrends: issueEpicTrendSources(report),
  issueEpicStats: issueEpicStatSources(report),
});

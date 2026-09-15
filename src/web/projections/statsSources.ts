import type { PublishedData } from '~/cli/published_data';
import { epicFields, issueFields, mergeRequestFields } from './population';

// An island's props are serialised into the page, so the fields selected here are the fields published.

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

// `private` is selected because the panel summarises one half rather than listing it.
const statsFields = (family: PublishedData['assigned_merge_requests']) =>
  mergeRequestFields(family, {
    shared: ['private', 'projectId', 'mergedAt', 'mergeDurationSeconds', 'totalLinesAdded', 'totalLinesDeleted', 'commitCount'], // prettier-ignore
    publicOnly: ['milestone', 'projectName', 'title', 'webUrl', 'authorUsername'],
  });

export const mergeRequestStatSources = (data: PublishedData) => ({
  assignedMergeRequests: statsFields(data.assigned_merge_requests),
  authoredMergeRequests: statsFields(data.authored_merge_requests),
  reviewedMergeRequests: statsFields(data.reviewed_merge_requests),
});

// Both dates: the reader picks one. `milestone` is shared, as this chart counts the private with none.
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

// `milestone` is shared: a private issue's is the redacted placeholder, with an axis entry of its own.
export const issueEpicTrendSources = (data: PublishedData) => ({
  issues: issueFields(data.issues, {
    shared: ['issueTypes', 'createdAt', 'commentCount', 'milestone', 'weight'],
    publicOnly: ['title', 'webUrl', 'authorUsername', 'commentCounts'],
  }),
  epics: epicFields(data.epics, {
    shared: ['epicTypes', 'createdAt', 'commentCount'],
    publicOnly: ['title', 'webUrl'],
  }),
});

// `private` is shared: the panel counts the private half in and summarises it in one row.
// `milestone` is shared: a private issue's is the redacted placeholder, offered over the whole population.
// `id` is public-only: the listing drops the private records before it keys a row.
export const issueEpicStatSources = (data: PublishedData) => ({
  issues: issueFields(data.issues, {
    shared: ['issueTypes', 'private', 'createdAt', 'weight', 'milestone', 'commentCount', 'state', 'hasBlockingIssues', 'projectId'], // prettier-ignore
    publicOnly: ['projectFullPath', 'labels', 'id', 'title', 'webUrl', 'commentCounts', 'authorUsername'],
  }),
  epics: epicFields(data.epics, {
    shared: ['epicTypes', 'private', 'createdAt', 'commentCount', 'state', 'groupId'],
    publicOnly: ['groupFullPath', 'labels', 'title', 'webUrl', 'commentCounts', 'id'],
  }),
});

// An epic carries no weight and names no project, so the epic reading omits both.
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

import type { PublishedData } from '../node/published_data';
import { epicFields, issueFields, mergeRequestFields } from './population';

/**
 * What each island on the stats page is handed, projected out of the published data.
 *
 * An island's props are serialised into the page, so the fields a page selects here are the fields
 * it publishes. Every projection below is the field list of one reading, and a figure that starts
 * reading another field is a change to this file rather than a silently wider page.
 *
 * Each island here counts private work as well as listing public work, so each projection has two
 * arms: the aggregates on both buckets, the content on the public one. What each island reads is
 * the reading its own module declares — the page is where the two are checked against each other.
 */

const cycleTimeMergeRequestFields = (family: PublishedData['assigned_merge_requests']) =>
  mergeRequestFields(family, {
    shared: ['private', 'createdAt', 'mergedAt'],
    publicOnly: ['title', 'webUrl', 'projectName', 'authorUsername', 'reviewerUsernames', 'labels'],
  });

/** One dot per merged record, and what the panel says about the one the reader clicked. */
export const mergeRequestCycleTimeSources = (data: PublishedData) => ({
  assignedMergeRequests: cycleTimeMergeRequestFields(data.assigned_merge_requests),
  authoredMergeRequests: cycleTimeMergeRequestFields(data.authored_merge_requests),
  reviewedMergeRequests: cycleTimeMergeRequestFields(data.reviewed_merge_requests),
});

/**
 * The four figures across the panel, the two lists its filter offers, and what the merge request
 * lists under it render. `private` because the panel tells the two halves apart to summarise one
 * of them rather than list it.
 */
const statsFields = (family: PublishedData['assigned_merge_requests']) =>
  mergeRequestFields(family, {
    shared: ['private', 'projectId', 'mergedAt', 'reviewDurationSeconds', 'totalLinesAdded', 'totalLinesDeleted', 'commitCount'], // prettier-ignore
    publicOnly: ['milestone', 'projectName', 'title', 'webUrl', 'authorUsername'],
  });

export const mergeRequestStatSources = (data: PublishedData) => ({
  assignedMergeRequests: statsFields(data.assigned_merge_requests),
  authoredMergeRequests: statsFields(data.authored_merge_requests),
  reviewedMergeRequests: statsFields(data.reviewed_merge_requests),
});

/**
 * The months, milestones and lines the trend chart plots, and the fields the merge request lists
 * under it render. Both dates: the reader picks which one a record is plotted against. The
 * milestone is shared here and public-only above, because this chart lists the records that have
 * none and counts the private ones among them.
 */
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

/**
 * The months, milestones and weights the issue and epic trend chart plots, and what the issue
 * lists under it render. A private issue's milestone is the redacted placeholder, which the chart
 * has always given an axis entry of its own.
 */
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

/**
 * The panel's seven figures, the two lists its filter offers, and what its per-project listing
 * renders. `private` is folded on both arms because the panel counts the private half into every
 * figure and summarises it in one row rather than listing it. The milestone is shared for the same
 * reason as the trend reading above: a private issue's is the redacted placeholder, and the filter
 * offers it over the whole population. Identity is public-only on both arms: the listing keys its
 * rows on `id`, and the listing drops the private records before it reaches for one.
 */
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

/** The same panel over issues and epics. An epic carries no weight and names no project. */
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

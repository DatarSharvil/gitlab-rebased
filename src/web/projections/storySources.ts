import type { PublishedData } from '~/cli/published_data';
import type { StorySources } from '../index/storyFigures';
import { contributionsOf, epicFields, issueFields, mergeRequestFields } from './population';

const LINKED = ['title', 'webUrl', 'commentCounts'] as const;

export const storySources = (data: PublishedData): Omit<StorySources, 'username' | 'joinedAt'> => {
  const authoredMergeRequests = mergeRequestFields(data.authored_merge_requests, {
    shared: ['createdAt', 'mergedAt', 'projectId', 'totalLinesAdded', 'totalLinesDeleted'],
    publicOnly: [...LINKED, 'projectName', 'projectFullPath', 'reviewerUsernames', 'commitCounts', 'fileTypeCounts'],
  });
  const reviewedMergeRequests = mergeRequestFields(data.reviewed_merge_requests, {
    shared: ['createdAt', 'projectId'],
    publicOnly: [...LINKED, 'projectFullPath', 'authorUsername'],
  });
  const issues = issueFields(data.issues, {
    shared: ['createdAt', 'closedAt'],
    publicOnly: [...LINKED, 'projectFullPath'],
  });
  const epics = epicFields(data.epics, { shared: ['createdAt', 'closedAt'], publicOnly: [...LINKED, 'groupFullPath'] });

  return { authoredMergeRequests, reviewedMergeRequests, issues, epics, contributions: contributionsOf(data) };
};

export const storyData = (report: PublishedData) => ({
  userInfo: report.user_info,
  capabilities: report.run_capabilities,
  story: storySources(report),
});

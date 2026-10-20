import type { PublishedData } from '~/cli/published_data';
import type { StorySources } from '../index/storyFigures';
import { contributionsOf, epicFields, issueFields, mergeRequestFields } from './population';

export const storySources = (data: PublishedData): Omit<StorySources, 'username'> => {
  const authoredMergeRequests = mergeRequestFields(data.authored_merge_requests, {
    shared: ['createdAt', 'mergedAt', 'projectId', 'totalLinesAdded', 'totalLinesDeleted'],
    publicOnly: ['projectName', 'reviewerUsernames', 'commitCounts', 'fileTypeCounts'],
  });
  const reviewedMergeRequests = mergeRequestFields(data.reviewed_merge_requests, {
    shared: ['createdAt', 'projectId'],
    publicOnly: ['authorUsername', 'commentCounts'],
  });
  const issues = issueFields(data.issues, { shared: ['createdAt', 'closedAt'] });
  const epics = epicFields(data.epics, { shared: ['createdAt', 'closedAt'] });

  return { authoredMergeRequests, reviewedMergeRequests, issues, epics, contributions: contributionsOf(data) };
};

export const storyData = (report: PublishedData) => ({
  userInfo: report.user_info,
  capabilities: report.run_capabilities,
  story: storySources(report),
});

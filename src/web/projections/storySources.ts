import type { PublishedData } from '~/cli/published_data';
import type { StorySources } from '../index/storyFigures';
import type { StoryCapabilities } from '../index/storyYear';
import { contributionsOf, epicFields, issueFields, mergeRequestFields } from './population';

export const storySources = (data: PublishedData): Omit<StorySources, 'username' | 'joinedAt'> => {
  const authoredMergeRequests = mergeRequestFields(data.authored_merge_requests, {
    shared: ['createdAt', 'mergedAt', 'projectId', 'totalLinesAdded', 'totalLinesDeleted'],
    publicOnly: ['commentCounts', 'projectName', 'title', 'reviewerUsernames', 'commitCounts'],
  });
  const reviewedMergeRequests = mergeRequestFields(data.reviewed_merge_requests, {
    shared: ['createdAt', 'mergedAt', 'approvedAt'],
    publicOnly: ['commentCounts', 'authorUsername'],
  });
  const issues = issueFields(data.issues, { shared: ['createdAt', 'closedAt'], publicOnly: ['commentCounts'] });
  const epics = epicFields(data.epics, { shared: ['createdAt', 'closedAt'], publicOnly: ['commentCounts'] });

  return { authoredMergeRequests, reviewedMergeRequests, issues, epics, contributions: contributionsOf(data) };
};

export const storyReader = ({ user_info: { username, avatarUrl, joinedAt } }: PublishedData) => ({
  username,
  avatarUrl,
  joinedAt,
});

export const storyCapabilities = ({
  run_capabilities: { diffStats, activityEvents },
}: PublishedData): StoryCapabilities => ({ diffStats, activityEvents });

export const storyData = (report: PublishedData) => ({
  userInfo: report.user_info,
  reader: storyReader(report),
  capabilities: storyCapabilities(report),
  story: storySources(report),
});

import type { PublishedData } from '~/cli/published_files';
import type { StorySources } from '../index/storyFigures';
import type { StoryCapabilities } from '../index/storyYear';
import { awardFields, awardsOf, contributionsOf, epicFields, issueFields, mergeRequestFields } from './population';

export const storySources = (data: PublishedData): Omit<StorySources, 'username' | 'joinedAt' | 'instanceUrl'> => {
  const authoredMergeRequests = mergeRequestFields(data.authored_merge_requests, {
    shared: [
      'createdAt',
      'mergedAt',
      'projectId',
      'totalLinesAdded',
      'totalLinesDeleted',
      'pipelineCount',
      'failedJobCount',
    ],
    publicOnly: [
      'commentCounts',
      'projectName',
      'title',
      'reviewerUsernames',
      'commitCounts',
      'webUrl',
      'projectFullPath',
    ],
  });
  const reviewedMergeRequests = mergeRequestFields(data.reviewed_merge_requests, {
    shared: ['createdAt'],
    publicOnly: ['commentCounts', 'authorUsername'],
  });
  const issues = issueFields(data.issues, {
    shared: ['createdAt', 'closedAt', 'state', 'commentCount'],
    publicOnly: ['commentCounts', 'title', 'webUrl'],
  });
  const epics = epicFields(data.epics, { shared: ['createdAt', 'closedAt'], publicOnly: ['commentCounts'] });
  const awards = awardsOf(data);

  return {
    authoredMergeRequests,
    reviewedMergeRequests,
    issues,
    epics,
    contributions: contributionsOf(data, ['projectId', 'projectName', 'projectFullPath']),
    awards: awards && awardFields(awards, { shared: ['createdAt'], publicOnly: ['name', 'groupFullPath'] }),
  };
};

export const storyReader = ({ user_info: { username, avatarUrl, joinedAt } }: PublishedData) => ({
  username,
  avatarUrl,
  joinedAt,
});

export const storyCapabilities = ({ run_capabilities: { diffStats } }: PublishedData): StoryCapabilities => ({
  diffStats,
});

export const storyData = (report: PublishedData) => ({
  userInfo: report.user_info,
  reader: storyReader(report),
  capabilities: storyCapabilities(report),
  story: storySources(report),
});

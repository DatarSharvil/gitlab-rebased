import type { PublishedData } from '~/cli/published_data';
import type { StorySources } from '../index/storyFigures';
import { epicFields, issueFields, mergeRequestFields } from './population';

// An island's props are serialised into the page, so the fields selected here are the fields published.

// `user_info` is handed over whole, which a page may do: one bucket, with no private half to leave behind.
export const storySources = (data: PublishedData): Omit<StorySources, 'username'> => {
  // `projectId` is shared: the count is de-duplicated across two families, and an opaque id is publishable.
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

  // Bound above, not inlined: inlined, a field the reading declares and this file forgot would compile.
  return { authoredMergeRequests, reviewedMergeRequests, issues, epics };
};

import type { PublishedData } from '~/cli/published_data';
import type { StorySources } from '../utils/storyFigures';
import { epicFields, issueFields, mergeRequestFields } from './population';

/**
 * What the story island is handed, projected out of the published data.
 *
 * An island's props are serialised into the page, so the fields a page selects here are the fields
 * it publishes. The projection below is the field list of the one reading the story has, and a
 * figure that starts reading another field is a change to this file rather than a silently wider
 * page.
 */

/**
 * The four families the story counts, and not the reader's username the figures are counted
 * against: the island is handed `user_info` whole, which a page may do — it arrives in one bucket
 * and has no private half to leave behind.
 */
export const storySources = (data: PublishedData): Omit<StorySources, 'username'> => {
  // `projectId` on both arms, which the project count needs: it is over the whole population and
  // de-duplicated across two families, so neither can be handed a count of its own instead. An
  // opaque id, as the stats page already publishes; the name and the path stay public-only.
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

  // Bound above rather than inlined here, where each projection's keys would be inferred from the
  // reading and a field the reading declares and this file forgot would compile.
  return { authoredMergeRequests, reviewedMergeRequests, issues, epics };
};

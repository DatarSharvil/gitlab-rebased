import type { PublishedData } from '../node/published_data';
import { publicMergeRequestFamilies } from './mergeRequestFamilies';
import { mergeRequestFields } from './population';

/**
 * What each island on the code page is handed, projected out of the published data.
 *
 * An island's props are serialised into the page, so the fields a page selects here are the fields
 * it publishes. Every projection below is the field list of one reading, and a figure that starts
 * reading another field is a change to this file rather than a silently wider page.
 */

/** The files and diffs a file type is tallied off, read by the diff panel and the language breakdown. */
export const fileTypeSources = (data: PublishedData) =>
  publicMergeRequestFamilies(data, 'projectFullPath', 'fileTypeCounts', 'diffStats');

/** The diffs a directory's impact is summed from. No file type: this one buckets by path instead. */
export const directorySources = (data: PublishedData) =>
  publicMergeRequestFamilies(data, 'projectFullPath', 'diffStats');

/** The lines a day and a milestone are credited with. */
export const codeTimelineSources = (data: PublishedData) =>
  publicMergeRequestFamilies(data, 'projectFullPath', 'mergedAt', 'milestone', 'totalLinesAdded', 'totalLinesDeleted');

/**
 * The pipeline and job aggregates the CI/CD panel folds, off both buckets, and the path its
 * project filter offers. Every figure is an aggregate a private record carries; the path is on the
 * public one alone, which is why the filter narrows to the itemised bucket whatever the toggle says.
 */
const ciFields = (family: PublishedData['assigned_merge_requests']) =>
  mergeRequestFields(family, {
    shared: ['pipelineCount', 'jobCount', 'pipelineDuration', 'jobDuration', 'jobStatusCounts'],
    publicOnly: ['projectFullPath'],
  });

export const ciSources = (data: PublishedData) => ({
  assignedMRs: ciFields(data.assigned_merge_requests),
  authoredMRs: ciFields(data.authored_merge_requests),
  reviewedMRs: ciFields(data.reviewed_merge_requests),
});

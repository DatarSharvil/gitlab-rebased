import type { PublishedData } from '~/cli/published_data';
import { publicMergeRequestFamilies } from './mergeRequestFamilies';
import { mergeRequestFields } from './population';

// An island's props are serialised into the page, so the fields selected here are the fields published.

export const fileTypeSources = (data: PublishedData) =>
  publicMergeRequestFamilies(data, 'projectFullPath', 'fileTypeCounts', 'diffStats');

// No file type counts: this one buckets by path instead.
export const directorySources = (data: PublishedData) =>
  publicMergeRequestFamilies(data, 'projectFullPath', 'diffStats');

export const codeTimelineSources = (data: PublishedData) =>
  publicMergeRequestFamilies(data, 'projectFullPath', 'mergedAt', 'milestone', 'totalLinesAdded', 'totalLinesDeleted');

// The path is public-only, which is why the filter narrows to the itemised bucket whatever the toggle says.
const ciFields = (family: PublishedData['assigned_merge_requests']) =>
  mergeRequestFields(family, {
    shared: ['pipelineCount', 'pipelineDuration', 'jobCount', 'failedJobCount', 'pipelineStatusCounts'],
    publicOnly: ['projectFullPath'],
  });

export const ciSources = (data: PublishedData) => ({
  assignedMRs: ciFields(data.assigned_merge_requests),
  authoredMRs: ciFields(data.authored_merge_requests),
  reviewedMRs: ciFields(data.reviewed_merge_requests),
});

import type { PublishedData } from '~/cli/published_data';
import { publicMergeRequestFamilies } from './mergeRequestFamilies';
import { mergeRequestFields } from './population';

export const fileTypeSources = (data: PublishedData) =>
  publicMergeRequestFamilies(data, 'projectFullPath', 'fileTypeCounts', 'diffStats');

export const directorySources = (data: PublishedData) =>
  publicMergeRequestFamilies(data, 'projectFullPath', 'diffStats');

export const codeTimelineSources = (data: PublishedData) =>
  publicMergeRequestFamilies(data, 'projectFullPath', 'mergedAt', 'milestone', 'totalLinesAdded', 'totalLinesDeleted');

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

export const codeData = (report: PublishedData) => ({
  userInfo: report.user_info,
  capabilities: report.run_capabilities,
  fileTypes: fileTypeSources(report),
  directories: directorySources(report),
  timeline: codeTimelineSources(report),
  ci: ciSources(report),
});

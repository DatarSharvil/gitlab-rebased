import { fetchingOf } from '~/cli/interface_map/fetching';
import { publishedRecords } from '~/cli/interface_map/published_fields';
import type { PublishedData, PublishedFile } from '~/cli/published_data';
import type { StoryCardSources } from '../figures/storyCard';
import { contributionsOf, epicFields, issueFields, mergeRequestFields } from './population';

export const LISTED_FILES = [
  'user_info',
  'authored_merge_requests',
  'reviewed_merge_requests',
  'assigned_merge_requests',
  'issues',
  'epics',
  'contributions',
  'run_capabilities',
] as const satisfies readonly PublishedFile[];

export interface PublishedFileExamples {
  publicRecords: number | null;
  privateRecords: number | null;
  examples: Record<string, unknown>;
}

const isEmpty = (value: unknown): boolean =>
  value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);

export const recordSetsOf = (file: PublishedFile) => {
  const records = publishedRecords().filter((candidate) => candidate.file === file);
  const publicSet = records.find(({ bucket }) => bucket !== 'private');
  const collection = publicSet?.collection ?? file;

  return {
    records,
    publicSet,
    privateSet: records.find(({ bucket }) => bucket === 'private'),
    collection,
    readBack: fetchingOf(file, collection)?.readBack ?? {},
  };
};

const examplesOf = (report: PublishedData, file: PublishedFile): PublishedFileExamples => {
  const held = (report[file] ?? {}) as Record<string, unknown>;
  const { publicSet, privateSet, readBack } = recordSetsOf(file);
  const listOf = (key: string | undefined): Record<string, unknown>[] =>
    key === undefined ? [held] : ((held[key] as Record<string, unknown>[] | undefined) ?? []);
  const publicList = publicSet ? listOf(publicSet.key) : [];
  const examples: Record<string, unknown> = {};

  for (const field of publicSet?.fields ?? []) {
    const found = publicList.map((record) => record[field]).find((value) => !isEmpty(value));

    if (found !== undefined && !(field in readBack)) examples[field] = Array.isArray(found) ? found.slice(0, 1) : found;
  }

  return {
    publicRecords: publicSet?.bucket ? publicList.length : null,
    privateRecords: privateSet ? listOf(privateSet.key).length : null,
    examples,
  };
};

export const publishedFileExamples = (report: PublishedData) =>
  Object.fromEntries(LISTED_FILES.map((file) => [file, examplesOf(report, file)])) as Record<
    (typeof LISTED_FILES)[number],
    PublishedFileExamples
  >;

export const storyCardSources = (report: PublishedData): StoryCardSources => ({
  authoredMergeRequests: mergeRequestFields(report.authored_merge_requests, {
    shared: [
      'createdAt',
      'mergedAt',
      'projectId',
      'totalLinesAdded',
      'totalLinesDeleted',
      'pipelineCount',
      'failedJobCount',
      'pipelineDuration',
    ],
    publicOnly: ['title', 'projectName', 'reviewerUsernames', 'commitCounts', 'fileTypeCounts'],
  }),
  reviewedMergeRequests: mergeRequestFields(report.reviewed_merge_requests, {
    shared: ['createdAt', 'projectId'],
    publicOnly: ['authorUsername', 'commentCounts'],
  }),
  issues: issueFields(report.issues, { shared: ['createdAt', 'closedAt'], publicOnly: ['commentCounts'] }),
  epics: epicFields(report.epics, { shared: ['createdAt', 'closedAt'], publicOnly: ['commentCounts'] }),
  contributions: contributionsOf(report),
  username: report.user_info.username,
  joinedAt: report.user_info.joinedAt,
  capabilities: report.run_capabilities,
});

export const dataData = (report: PublishedData) => ({
  userInfo: report.user_info,
  story: storyCardSources(report),
  files: publishedFileExamples(report),
});

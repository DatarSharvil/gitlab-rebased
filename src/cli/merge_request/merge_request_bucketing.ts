import { z } from 'zod';
import { A_FIELD, count, listOf, text, UNBOUNDED_TEXT } from '~/shared/bounds';
import { httpUrlSchema } from '~/shared/httpUrlSchema';
import {
  type Bucketing,
  everyOpen,
  everyShared,
  open,
  PRIVATE_FLAG,
  schemasOf,
  shared,
  split,
} from '../publishability/buckets';
import { inProject, MERGE_REQUEST } from '../publishability/privacy';
import { PRIVATE_MILESTONE } from '../publishability/redaction';
import type { MergeRequest } from './merge_request_fetch';
import {
  getMergeRequestStatistics,
  mergeRequestAggregateStatisticsSchema,
  mergeRequestItemisedStatisticsSchema,
} from './merge_request_statistics';

const FIELDS = {
  projectId: shared(text(A_FIELD)),
  private: PRIVATE_FLAG,
  projectVisibility: open(z.literal('public')),
  createdAt: shared(text(A_FIELD)),
  mergedAt: shared(text(A_FIELD).nullable().optional()),
  ...everyShared(mergeRequestAggregateStatisticsSchema.shape),
  ...everyOpen(mergeRequestItemisedStatisticsSchema.shape),
  milestone: split(text(UNBOUNDED_TEXT).optional().nullable(), z.literal(PRIVATE_MILESTONE).nullable()),
  iid: open(text(A_FIELD)),
  title: open(text(A_FIELD)),
  webUrl: open(httpUrlSchema),
  projectName: open(text(A_FIELD)),
  projectFullPath: open(text(A_FIELD)),
  diffStats: open(listOf(z.object({ additions: count, deletions: count, path: text(UNBOUNDED_TEXT) }))),
  authorUsername: open(text(A_FIELD)),
  reviewerUsernames: open(listOf(text(A_FIELD))),
  labels: open(listOf(text(A_FIELD)).optional().nullable()),
};

export const MERGE_REQUESTS: Bucketing<MergeRequest, typeof FIELDS> = {
  kind: MERGE_REQUEST,
  fields: FIELDS,
  // A merge request carries no confidentiality flag of its own.
  facts: ({ project }) => ({ confidential: false, ...inProject(project) }),
  subject: (mr, ref) => `MR ${ref(mr.project.fullPath)}!${mr.iid}`,
  shared: (mr) => ({
    projectId: mr.project.id,
    createdAt: mr.createdAt,
    mergedAt: mr.mergedAt,
    ...getMergeRequestStatistics(mr).aggregate,
  }),
  publish: (mr) => ({
    ...getMergeRequestStatistics(mr).itemised,
    private: false,
    projectVisibility: mr.project.visibility as 'public',
    iid: mr.iid,
    authorUsername: mr.author.username,
    diffStats: mr.diffStats,
    projectName: mr.project.name,
    projectFullPath: mr.project.fullPath,
    title: mr.title,
    webUrl: mr.webUrl,
    reviewerUsernames: mr.reviewers.nodes.map((reviewer) => reviewer.username),
    labels: mr.labels?.nodes.map((label) => label.title),
    milestone: mr.milestone?.title,
  }),
  redact: (mr) => ({
    private: true,
    milestone: mr.milestone ? PRIVATE_MILESTONE : null,
  }),
};

export const { open: publicMergeRequestSchema, redacted: privateMergeRequestSchema } = schemasOf(MERGE_REQUESTS);

export const mergeRequestsSchema = z
  .object({
    publicMergeRequests: listOf(publicMergeRequestSchema),
    privateMergeRequests: listOf(privateMergeRequestSchema),
  })
  .strict();

export type ReviewedMergeRequest = MergeRequest & { approvedAt?: string | null };

const REVIEWED_FIELDS = { ...FIELDS, approvedAt: FIELDS.mergedAt };

export const REVIEWED_MERGE_REQUESTS: Bucketing<ReviewedMergeRequest, typeof REVIEWED_FIELDS> = {
  ...MERGE_REQUESTS,
  fields: REVIEWED_FIELDS,
  shared: (mr) => ({ ...MERGE_REQUESTS.shared(mr), approvedAt: mr.approvedAt }),
};

export const { open: publicReviewedMergeRequestSchema, redacted: privateReviewedMergeRequestSchema } =
  schemasOf(REVIEWED_MERGE_REQUESTS);

export const reviewedMergeRequestsSchema = z
  .object({
    publicMergeRequests: listOf(publicReviewedMergeRequestSchema),
    privateMergeRequests: listOf(privateReviewedMergeRequestSchema),
  })
  .strict();

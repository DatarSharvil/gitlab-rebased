import { z } from 'zod';
import { A_FIELD, count, listOf, text, UNBOUNDED_TEXT } from '~/shared/bounds';
import { httpUrlSchema } from '~/shared/httpUrlSchema';
import { type Bucketing, open, PRIVATE_FLAG, redacted, schemasOf, shared, split } from '../publishability/buckets';
import { ISSUE, inProject } from '../publishability/privacy';
import { PRIVATE_MILESTONE } from '../publishability/redaction';
import { commentItemisedStatisticsSchema, commentStatistics } from '../run/comment_statistics';
import type { Issue, Project } from './issue_fetch';

export type UniqueIssue = Issue & { issueTypes: ('Authored' | 'Assigned')[] };

const FIELDS = {
  issueTypes: shared(listOf(z.union([z.literal('Authored'), z.literal('Assigned')]))),
  projectId: shared(text(A_FIELD)),
  private: PRIVATE_FLAG,
  createdAt: shared(text(A_FIELD)),
  closedAt: shared(text(A_FIELD).nullable()),
  weight: shared(z.number().nullable()),
  state: shared(text(A_FIELD)),
  hasBlockingIssues: shared(z.boolean()),
  hasEpic: shared(z.boolean()),
  commentCount: shared(count),
  commentCounts: open(commentItemisedStatisticsSchema.shape.commentCounts),
  issueId: redacted(text(A_FIELD)),
  milestone: split(text(UNBOUNDED_TEXT).nullable(), z.literal(PRIVATE_MILESTONE).nullable()),
  confidential: open(z.literal(false)),
  iid: open(text(A_FIELD)),
  assigneeUsernames: open(listOf(text(A_FIELD))),
  id: open(text(A_FIELD)),
  title: open(text(A_FIELD)),
  webUrl: open(httpUrlSchema),
  projectName: open(text(A_FIELD)),
  projectFullPath: open(text(A_FIELD)),
  authorUsername: open(text(A_FIELD)),
  labels: open(listOf(text(A_FIELD))),
};

export const ISSUES: Bucketing<UniqueIssue, typeof FIELDS> = {
  kind: ISSUE,
  fields: FIELDS,
  facts: ({ confidential, project }) => ({ confidential, ...inProject(project) }),
  subject: (issue, ref) => `issue ${ref(issue.project?.fullPath)} ${issue.id}`,
  shared: (issue) => ({
    issueTypes: issue.issueTypes,
    projectId: issue.project?.id ?? `gid://gitlab/Project/${issue.projectId}`,
    createdAt: issue.createdAt,
    closedAt: issue.closedAt,
    weight: issue.weight ?? null,
    state: issue.state,
    hasBlockingIssues: (issue.blockedByIssues?.nodes.length ?? 0) > 0,
    hasEpic: !!issue.epic,
    commentCount: commentStatistics(issue.notes?.nodes).aggregate.commentCount,
  }),
  publish: (issue) => ({
    ...commentStatistics(issue.notes?.nodes).itemised,
    private: false,
    milestone: issue.milestone?.title ?? null,
    confidential: issue.confidential as false,
    iid: issue.iid,
    id: issue.id,
    title: issue.title,
    webUrl: issue.webUrl,
    projectName: (issue.project as Project).name,
    projectFullPath: (issue.project as Project).fullPath,
    authorUsername: issue.author?.username ?? 'unknown',
    assigneeUsernames: issue.assignees?.nodes.map((assignee) => assignee.username) ?? [],
    labels: issue.labels.nodes.map((label) => label.title),
  }),
  redact: (issue) => ({
    private: true,
    issueId: issue.id,
    milestone: issue.milestone ? PRIVATE_MILESTONE : null,
  }),
};

export const { open: publicIssueSchema, redacted: privateIssueSchema } = schemasOf(ISSUES);

export const issuesSchema = z
  .object({
    publicIssues: listOf(publicIssueSchema),
    privateIssues: listOf(privateIssueSchema),
  })
  .strict();

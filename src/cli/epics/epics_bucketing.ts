import { z } from 'zod';
import { A_FIELD, count, listOf, text } from '~/shared/bounds';
import { httpUrlSchema } from '~/shared/httpUrlSchema';
import { type Bucketing, open, PRIVATE_FLAG, schemasOf, shared } from '../publishability/buckets';
import { EPIC } from '../publishability/privacy';
import { commentItemisedStatisticsSchema, commentStatistics } from '../run/comment_statistics';
import type { Epic } from './epics_fetch';

export type UniqueEpic = Epic & { epicTypes: ('Authored' | 'Assigned')[] };

const FIELDS = {
  epicTypes: shared(listOf(z.union([z.literal('Authored'), z.literal('Assigned')]))),
  id: shared(text(A_FIELD)),
  groupId: shared(text(A_FIELD)),
  private: PRIVATE_FLAG,
  createdAt: shared(text(A_FIELD)),
  closedAt: shared(text(A_FIELD).nullable()),
  state: shared(text(A_FIELD)),
  commentCount: shared(count),
  commentCounts: open(commentItemisedStatisticsSchema.shape.commentCounts),
  confidential: open(z.literal(false)),
  participantUsernames: open(listOf(text(A_FIELD))),
  title: open(text(A_FIELD)),
  webUrl: open(httpUrlSchema),
  groupFullPath: open(text(A_FIELD)),
  authorUsername: open(text(A_FIELD)),
  labels: open(listOf(text(A_FIELD))),
};

export const EPICS: Bucketing<UniqueEpic, typeof FIELDS> = {
  kind: EPIC,
  fields: FIELDS,
  facts: ({ confidential, group }) => ({ confidential, groupRef: group.id, groupVisibility: group.visibility }),
  subject: (epic) => `epic ${epic.id}`,
  shared: (epic) => ({
    epicTypes: epic.epicTypes,
    id: epic.id,
    groupId: epic.group.id,
    createdAt: epic.createdAt,
    closedAt: epic.closedAt,
    state: epic.state,
    commentCount: commentStatistics(epic.notes.nodes).aggregate.commentCount,
  }),
  publish: (epic) => ({
    ...commentStatistics(epic.notes.nodes).itemised,
    private: false,
    confidential: epic.confidential as false,
    title: epic.title,
    webUrl: epic.webUrl,
    groupFullPath: epic.group.fullPath,
    authorUsername: epic.author.username,
    participantUsernames: epic.participants.nodes.map((participant) => participant.username),
    labels: epic.labels?.nodes.map((label) => label.title) ?? [],
  }),
  redact: () => ({ private: true }),
};

export const { open: publicEpicSchema, redacted: privateEpicSchema } = schemasOf(EPICS);

export const epicsSchema = z
  .object({
    publicEpics: listOf(publicEpicSchema),
    privateEpics: listOf(privateEpicSchema),
  })
  .strict();

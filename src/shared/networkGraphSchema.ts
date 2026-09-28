import { z } from 'zod';
import { A_FIELD, listOf, text } from './bounds';
import { httpUrlSchema } from './httpUrlSchema';

// A redacted schema shares no block with its public sibling, so a key added here cannot reach it.
export const publicEpicSchemaFields = z
  .object({
    isDirectlyRelatedToUser: z.boolean(),
    id: text(A_FIELD),
    parentId: text(A_FIELD).optional(),
    epicType: listOf(z.union([z.literal('Authored'), z.literal('Assigned'), z.literal('NA')])),
    // Pins the raw fact behind the verdict, so a classifier that answers wrongly fails this parse.
    confidential: z.literal(false),
    title: text(A_FIELD),
    webUrl: httpUrlSchema,
  })
  .strict();

export const privateNetworkGraphEpicSchema = z
  .object({
    isDirectlyRelatedToUser: z.boolean(),
    id: text(A_FIELD),
    parentId: text(A_FIELD).optional(),
    epicType: listOf(z.union([z.literal('Authored'), z.literal('Assigned'), z.literal('NA')])),
    isPrivate: z.literal(true),
  })
  .strict();

export const publicNetworkGraphEpicSchema = publicEpicSchemaFields.extend({
  isPrivate: z.literal(false),
});

export const networkGraphEpicSchema = z.discriminatedUnion('isPrivate', [
  privateNetworkGraphEpicSchema,

  publicNetworkGraphEpicSchema,
]);

export const publicIssueSchemaFields = z
  .object({
    isDirectlyRelatedToUser: z.boolean(),
    id: text(A_FIELD),
    epicId: text(A_FIELD).optional(),
    projectGid: text(A_FIELD),
    issueType: listOf(z.union([z.literal('Authored'), z.literal('Assigned'), z.literal('NA')])),
    confidential: z.literal(false),
    title: text(A_FIELD),
    webUrl: httpUrlSchema,
    projectFullPath: text(A_FIELD),
    linkedIssueIds: listOf(text(A_FIELD)).optional(),
  })
  .strict();

export const publicNetworkGraphIssueSchema = publicIssueSchemaFields.extend({
  isPrivate: z.literal(false),
});

export const privateNetworkGraphIssueSchema = z
  .object({
    isDirectlyRelatedToUser: z.boolean(),
    id: text(A_FIELD),
    epicId: text(A_FIELD).optional(),
    projectGid: text(A_FIELD),
    issueType: listOf(z.union([z.literal('Authored'), z.literal('Assigned'), z.literal('NA')])),
    isPrivate: z.literal(true),
  })
  .strict();

export const networkGraphIssueSchema = z.discriminatedUnion('isPrivate', [
  publicNetworkGraphIssueSchema,
  privateNetworkGraphIssueSchema,
]);

export const publicMRSchemaFields = z
  .object({
    isDirectlyRelatedToUser: z.boolean(),
    id: text(A_FIELD),
    issueIds: listOf(text(A_FIELD)),
    projectGid: text(A_FIELD),
    mrType: listOf(
      z.union([z.literal('Reviewed'), z.literal('Authored'), z.literal('Assigned'), z.literal('Unrelated')]),
    ),
    // An MR carries no confidentiality flag, so the fact pinned here is its hosting project's visibility.
    projectVisibility: z.literal('public'),
    title: text(A_FIELD),
    webUrl: httpUrlSchema,
    projectFullPath: text(A_FIELD),
  })
  .strict();

export const publicNetworkGraphMRSchema = publicMRSchemaFields.extend({
  isPrivate: z.literal(false),
});

export const privateNetWorkGraphMRSchema = z
  .object({
    isDirectlyRelatedToUser: z.boolean(),
    id: text(A_FIELD),
    issueIds: listOf(text(A_FIELD)),
    projectGid: text(A_FIELD),
    mrType: listOf(
      z.union([z.literal('Reviewed'), z.literal('Authored'), z.literal('Assigned'), z.literal('Unrelated')]),
    ),
    isPrivate: z.literal(true),
  })
  .strict();

export const networkGraphMRSchema = z.discriminatedUnion('isPrivate', [
  publicNetworkGraphMRSchema,
  privateNetWorkGraphMRSchema,
]);

export const networkGraphInputSchema = z.object({
  epics: listOf(networkGraphEpicSchema),
  issues: listOf(networkGraphIssueSchema),
  mergeRequests: listOf(networkGraphMRSchema),
});

export type Epic = z.infer<typeof networkGraphEpicSchema>;
export type Issue = z.infer<typeof networkGraphIssueSchema>;
export type MergeRequest = z.infer<typeof networkGraphMRSchema>;
export type NetworkGraphInput = z.infer<typeof networkGraphInputSchema>;

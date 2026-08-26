import { z } from "zod";


const webUrlSchema = z.string().url();

const epicSchemaSharedFields = z
	.object({
		isDirectlyRelatedToUser: z.boolean(),
		id: z.string(),
		parentId: z.string().optional(),
		groupId: z.string().optional(),
		epicType: z.array(z.union([z.literal("Authored"), z.literal("Assigned"), z.literal("NA")])),
	})
	.strict();

export const publicEpicSchemaFields = epicSchemaSharedFields
	.extend({
		title: z.string(),
		iid: z.string(),
		webUrl: webUrlSchema,
		groupFullPath: z.string().optional(),
	})
	.strict();

export const privateNetworkGraphEpicSchema = epicSchemaSharedFields.extend({
	isPrivate: z.literal(true),
});

export const publicNetworkGraphEpicSchema = publicEpicSchemaFields.extend({
	isPrivate: z.literal(false),
});


export const networkGraphEpicSchema = z.discriminatedUnion("isPrivate", [
	
	privateNetworkGraphEpicSchema,
	
	publicNetworkGraphEpicSchema,
]);

// .strict(), like the epic fields above: a private node that arrives carrying a
// title or a URL must fail the run, not be quietly stripped of it. Stripping
// would keep the content out of published output but let the processor bug that
// put it there ship unnoticed.
const issueSchemaSharedFields = z
	.object({
		isDirectlyRelatedToUser: z.boolean(),
		id: z.string(),
		epicId: z.string().optional(),
		projectGid: z.string(),
		projectGroupId: z.string().optional().nullable(),
		issueType: z.array(z.union([z.literal("Authored"), z.literal("Assigned"), z.literal("NA")])),
		linkedIssueIds: z.array(z.string()).optional(),
	})
	.strict();

export const publicIssueSchemaFields = issueSchemaSharedFields.extend({
	iid: z.string(),
	title: z.string(),
	webUrl: webUrlSchema,
	projectFullPath: z.string(),
	projectName: z.string(),
	projectGroupId: z.string().optional().nullable(),
	projectGroupFullPath: z.string().optional().nullable(),
});

export const publicNetworkGraphIssueSchema = publicIssueSchemaFields.extend({
	isPrivate: z.literal(false),
});

export const privateNetworkGraphIssueSchema = issueSchemaSharedFields.extend({
	isPrivate: z.literal(true),
});

export const networkGraphIssueSchema = z.discriminatedUnion("isPrivate", [
	publicNetworkGraphIssueSchema,
	privateNetworkGraphIssueSchema,
]);


const mergeRequestSchemaSharedFields = z
	.object({
		isDirectlyRelatedToUser: z.boolean(),
		id: z.string(),
		issueIds: z.array(z.string()),
		projectGid: z.string(),
		projectGroupId: z.string().optional().nullable(),
		authorUsername: z.string(),
		reviewerUsernames: z.array(z.string()),
		mrType: z.array(
			z.union([z.literal("Reviewed"), z.literal("Authored"), z.literal("Assigned"), z.literal("Unrelated")]),
		),
	})
	.strict();

export const publicMRSchemaFields = mergeRequestSchemaSharedFields.extend({
  title: z.string(),
  webUrl: webUrlSchema,
  projectFullPath: z.string(),
  projectName: z.string(),
  projectGroupId: z.string().optional().nullable(),
  projectGroupFullPath: z.string().optional().nullable(),
});
export const publicNetworkGraphMRSchema = publicMRSchemaFields.extend({
  isPrivate: z.literal(false),
});

export const privateNetWorkGraphMRSchema = mergeRequestSchemaSharedFields.extend({
  isPrivate: z.literal(true),
});

export const networkGraphMRSchema = z.discriminatedUnion("isPrivate", [
  publicNetworkGraphMRSchema,
  privateNetWorkGraphMRSchema,
]);






















export const networkGraphInputSchema = z.object({
	epics: z.array(networkGraphEpicSchema),
	issues: z.array(networkGraphIssueSchema),
	mergeRequests: z.array(networkGraphMRSchema),
});


export type Epic = z.infer<typeof networkGraphEpicSchema>;
export type Issue = z.infer<typeof networkGraphIssueSchema>;
export type MergeRequest = z.infer<typeof networkGraphMRSchema>;
export type NetworkGraphInput = z.infer<typeof networkGraphInputSchema>;

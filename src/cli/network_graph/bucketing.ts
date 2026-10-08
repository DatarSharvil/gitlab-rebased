import type { z } from 'zod';
import type {
  NetworkGraphInput,
  privateNetWorkGraphMRSchema,
  privateNetworkGraphEpicSchema,
  privateNetworkGraphIssueSchema,
  publicEpicSchemaFields,
  publicIssueSchemaFields,
  publicMRSchemaFields,
  publicNetworkGraphEpicSchema,
  publicNetworkGraphIssueSchema,
  publicNetworkGraphMRSchema,
} from '~/shared/networkGraphSchema';
import { type Bucketing, type BucketOptions, bucket, type Redaction } from '../publishability/buckets';
import { type Classifier, EPIC, ISSUE, MERGE_REQUEST } from '../publishability/privacy';

export type EpicRecord = Omit<z.infer<typeof publicEpicSchemaFields>, 'confidential'> & {
  confidential: boolean;
  groupId: string | undefined;
};

export type IssueRecord = Omit<z.infer<typeof publicIssueSchemaFields>, 'confidential'> & {
  confidential: boolean;
  iid: string;
  projectGroupFullPath: string | null | undefined;
};

export type MergeRequestRecord = Omit<z.infer<typeof publicMRSchemaFields>, 'projectVisibility'> & {
  projectVisibility: string;
  projectGroupFullPath: string | null | undefined;
};

export interface GraphRecords {
  epics: EpicRecord[];
  issues: IssueRecord[];
  mergeRequests: MergeRequestRecord[];
}

export const EPIC_NODES: Bucketing<
  EpicRecord,
  z.infer<typeof publicNetworkGraphEpicSchema>,
  z.infer<typeof privateNetworkGraphEpicSchema>
> = {
  kind: EPIC,
  facts: (epic) => ({ confidential: epic.confidential, groupRef: epic.groupId }),
  subject: (epic) => `Epic ${epic.id}`,
  publish: (epic) => {
    if (epic.confidential) return null;
    return {
      id: epic.id,
      isDirectlyRelatedToUser: epic.isDirectlyRelatedToUser,
      parentId: epic.parentId,
      isPrivate: false,
      epicType: epic.epicType,
      confidential: epic.confidential,
      title: epic.title,
      webUrl: epic.webUrl,
    };
  },
  redact: (epic) => ({
    id: epic.id,
    isDirectlyRelatedToUser: epic.isDirectlyRelatedToUser,
    parentId: epic.parentId,
    isPrivate: true,
    epicType: ['NA'],
  }),
};

export const ISSUE_NODES: Bucketing<
  IssueRecord,
  z.infer<typeof publicNetworkGraphIssueSchema>,
  z.infer<typeof privateNetworkGraphIssueSchema>
> = {
  kind: ISSUE,
  facts: (issue) => ({
    confidential: issue.confidential,
    projectPath: issue.projectFullPath,
    projectId: issue.projectGid,
    groupRef: issue.projectGroupFullPath,
  }),
  subject: (issue, ref) => `Issue ${ref(issue.projectFullPath)}/${issue.iid}`,
  publish: (issue) => {
    if (issue.confidential) return null;
    return {
      id: issue.id,
      isPrivate: false,
      isDirectlyRelatedToUser: issue.isDirectlyRelatedToUser,
      projectGid: issue.projectGid,
      issueType: issue.issueType,
      epicId: issue.epicId,
      linkedIssueIds: issue.linkedIssueIds,
      confidential: issue.confidential,
      title: issue.title,
      webUrl: issue.webUrl,
      projectFullPath: issue.projectFullPath,
    };
  },
  redact: (issue) => ({
    id: issue.id,
    isPrivate: true,
    isDirectlyRelatedToUser: issue.isDirectlyRelatedToUser,
    projectGid: issue.projectGid,
    issueType: issue.issueType,
    epicId: issue.epicId,
  }),
};

const MR_NODES: Bucketing<
  MergeRequestRecord,
  z.infer<typeof publicNetworkGraphMRSchema>,
  z.infer<typeof privateNetWorkGraphMRSchema>
> = {
  kind: MERGE_REQUEST,
  facts: (mr) => ({
    confidential: false,
    projectPath: mr.projectFullPath,
    projectId: mr.projectGid,
    groupRef: mr.projectGroupFullPath,
  }),
  subject: (mr, ref) => `MR ${ref(mr.projectFullPath)}/${mr.id}`,
  publish: (mr) => {
    if (mr.projectVisibility !== 'public') return null;
    return {
      id: mr.id,
      isPrivate: false,
      isDirectlyRelatedToUser: mr.isDirectlyRelatedToUser,
      projectGid: mr.projectGid,
      issueIds: mr.issueIds,
      mrType: mr.mrType,
      projectVisibility: mr.projectVisibility,
      title: mr.title,
      webUrl: mr.webUrl,
      projectFullPath: mr.projectFullPath,
    };
  },
  redact: (mr) => ({
    id: mr.id,
    isPrivate: true,
    isDirectlyRelatedToUser: mr.isDirectlyRelatedToUser,
    projectGid: mr.projectGid,
    issueIds: mr.issueIds,
    mrType: mr.mrType,
  }),
};

export const bucketGraph = async (
  records: GraphRecords,
  classify: Classifier,
  options: BucketOptions = {},
): Promise<{ graph: NetworkGraphInput; redactions: Redaction[] }> => {
  const epics = await bucket(records.epics, EPIC_NODES, classify, options);
  const issues = await bucket(records.issues, ISSUE_NODES, classify, options);
  const mergeRequests = await bucket(records.mergeRequests, MR_NODES, classify, options);

  const graph = { epics: epics.published, issues: issues.published, mergeRequests: mergeRequests.published };

  return {
    graph: options.publicOnly ? withoutDanglingEdges(graph) : graph,
    redactions: [...epics.redactions, ...issues.redactions, ...mergeRequests.redactions],
  };
};

const withoutDanglingEdges = ({ epics, issues, mergeRequests }: NetworkGraphInput): NetworkGraphInput => {
  const drawn = new Set([...epics, ...issues].map(({ id }) => id));
  const ifDrawn = (id: string | undefined) => (id !== undefined && drawn.has(id) ? id : undefined);

  return {
    epics: epics.map((epic) => ({ ...epic, parentId: ifDrawn(epic.parentId) })),
    issues: issues.map((issue) => ({
      ...issue,
      epicId: ifDrawn(issue.epicId),
      ...(!issue.isPrivate &&
        issue.linkedIssueIds && { linkedIssueIds: issue.linkedIssueIds.filter((id) => drawn.has(id)) }),
    })),
    mergeRequests: mergeRequests.map((mr) => ({ ...mr, issueIds: mr.issueIds.filter((id) => drawn.has(id)) })),
  };
};

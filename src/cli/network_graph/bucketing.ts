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
import { type Bucketing, bucket, type Redaction } from '../publishability/buckets';
import { type Classifier, EPIC, ISSUE, MERGE_REQUEST } from '../publishability/privacy';

// A record is what the graph holds while it is still fetching, not the node it publishes: it
// carries the facts the classification and the follow-up queries need. The raw fact appears on
// both, widened back here to whatever the API answered.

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

const EPIC_NODES: Bucketing<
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

const ISSUE_NODES: Bucketing<
  IssueRecord,
  z.infer<typeof publicNetworkGraphIssueSchema>,
  z.infer<typeof privateNetworkGraphIssueSchema>
> = {
  kind: ISSUE,
  facts: (issue) => ({
    confidential: issue.confidential,
    projectPath: issue.projectFullPath,
    groupRef: issue.projectGroupFullPath,
  }),
  subject: (issue) => `Issue ${issue.projectFullPath}/${issue.iid}`,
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
  // A merge request has no confidentiality flag of its own, so it contributes a flat `false`.
  facts: (mr) => ({
    confidential: false,
    projectPath: mr.projectFullPath,
    groupRef: mr.projectGroupFullPath,
  }),
  subject: (mr) => `MR ${mr.projectFullPath}/${mr.id}`,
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

/**
 * Every family of the graph in the shape it publishes, and what the run owes the job log for the
 * nodes it withheld. Unlike the three processors, a family writes its two buckets as one array:
 * its node schema is a union, and an edge is drawn to a private node as readily as to a public one.
 */
export const bucketGraph = async (
  records: GraphRecords,
  classify: Classifier,
): Promise<{ graph: NetworkGraphInput; redactions: Redaction[] }> => {
  const epics = await bucket(records.epics, EPIC_NODES, classify);
  const issues = await bucket(records.issues, ISSUE_NODES, classify);
  const mergeRequests = await bucket(records.mergeRequests, MR_NODES, classify);

  return {
    graph: { epics: epics.published, issues: issues.published, mergeRequests: mergeRequests.published },
    redactions: [...epics.redactions, ...issues.redactions, ...mergeRequests.redactions],
  };
};

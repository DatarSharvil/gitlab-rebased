import type { z } from 'zod';
import type {
  Epic,
  Issue,
  MergeRequest,
  privateNetWorkGraphMRSchema,
  privateNetworkGraphEpicSchema,
  privateNetworkGraphIssueSchema,
  publicEpicSchemaFields,
  publicIssueSchemaFields,
  publicMRSchemaFields,
  publicNetworkGraphEpicSchema,
  publicNetworkGraphIssueSchema,
  publicNetworkGraphMRSchema,
} from '../../shared/GitLabNetworkSchema';
import { type Classifier, EPIC, ISSUE, MERGE_REQUEST } from '../privacy';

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

/** What was redacted and why, for the caller to log. Deciding and reporting stay apart. */
export interface Redaction {
  subject: string;
  reason: string;
}

export interface BucketedGraph {
  graph: {
    epics: Epic[];
    issues: Issue[];
    mergeRequests: MergeRequest[];
  };
  redacted: Redaction[];
}

// The reason a raw fact gives when it contradicts the verdict beside it. The verdict already
// fails closed; this second test is what narrows the record's fact to the literal the public
// node declares, so a disagreement redacts rather than ending the run at the parse.
const RAW_FACTS = 'raw visibility facts';

/** Which bucket each of the graph's records belongs in, and the node that bucket publishes. */
export const bucketNetworkGraph = async (records: GraphRecords, classify: Classifier): Promise<BucketedGraph> => {
  const redacted: Redaction[] = [];

  const epics: Epic[] = [];
  for (const epic of records.epics) {
    const { isPrivate, reason } = await classify(EPIC, { confidential: epic.confidential, groupRef: epic.groupId });
    if (isPrivate || epic.confidential) {
      redacted.push({ subject: `Epic ${epic.id}`, reason: isPrivate ? reason : RAW_FACTS });
      epics.push({
        id: epic.id,
        isDirectlyRelatedToUser: epic.isDirectlyRelatedToUser,
        parentId: epic.parentId,
        isPrivate: true,
        epicType: ['NA'],
      } satisfies z.infer<typeof privateNetworkGraphEpicSchema>);
      continue;
    }
    epics.push({
      id: epic.id,
      isDirectlyRelatedToUser: epic.isDirectlyRelatedToUser,
      parentId: epic.parentId,
      isPrivate: false,
      epicType: epic.epicType,
      confidential: epic.confidential,
      title: epic.title,
      webUrl: epic.webUrl,
    } satisfies z.infer<typeof publicNetworkGraphEpicSchema>);
  }

  const issues: Issue[] = [];
  for (const issue of records.issues) {
    const { isPrivate, reason } = await classify(ISSUE, {
      confidential: issue.confidential,
      projectPath: issue.projectFullPath,
      groupRef: issue.projectGroupFullPath,
    });
    if (isPrivate || issue.confidential) {
      redacted.push({ subject: `Issue ${issue.projectFullPath}/${issue.iid}`, reason: isPrivate ? reason : RAW_FACTS });
      issues.push({
        id: issue.id,
        isPrivate: true,
        isDirectlyRelatedToUser: issue.isDirectlyRelatedToUser,
        projectGid: issue.projectGid,
        issueType: issue.issueType,
        epicId: issue.epicId,
      } satisfies z.infer<typeof privateNetworkGraphIssueSchema>);
      continue;
    }
    issues.push({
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
    } satisfies z.infer<typeof publicNetworkGraphIssueSchema>);
  }

  const mergeRequests: MergeRequest[] = [];
  for (const mr of records.mergeRequests) {
    const { isPrivate, reason } = await classify(MERGE_REQUEST, {
      confidential: false,
      projectPath: mr.projectFullPath,
      groupRef: mr.projectGroupFullPath,
    });
    if (isPrivate || mr.projectVisibility !== 'public') {
      redacted.push({ subject: `MR ${mr.projectFullPath}/${mr.id}`, reason: isPrivate ? reason : RAW_FACTS });
      mergeRequests.push({
        id: mr.id,
        isPrivate: true,
        isDirectlyRelatedToUser: mr.isDirectlyRelatedToUser,
        projectGid: mr.projectGid,
        issueIds: mr.issueIds,
        mrType: mr.mrType,
      } satisfies z.infer<typeof privateNetWorkGraphMRSchema>);
      continue;
    }
    mergeRequests.push({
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
    } satisfies z.infer<typeof publicNetworkGraphMRSchema>);
  }

  return { graph: { epics, issues, mergeRequests }, redacted };
};

import type { GroupInfoClient } from '../groups/group_info_client';
import type { ProjectInfoClient } from '../projects/project_info_client';

/** Only a log line reads the reason; nothing branches on it. */
export interface Verdict {
  isPrivate: boolean;
  reason: string;
}

export interface RecordKind {
  noun: 'Issue' | 'MR' | 'Epic' | 'Project';
  /** Which missing reference fails this kind closed: an issue or an MR off a project, an epic off a group. */
  hostedBy: 'project' | 'group';
  /** Optional: a project needs nothing beyond being public, and an epic has no project to read a setting from. */
  furtherSetting?: {
    name: 'issuesPublic' | 'mrsPublic';
    reasonWhenOff: string;
  };
  groupAddressedBy: 'fullPath' | 'gid';
}

/** Everything else a verdict rests on comes from the two clients. */
export interface RecordFacts {
  /** Required, never optional: a caller that forgot it would publish the record. An MR has no flag, so `false`. */
  confidential: boolean;
  projectPath?: string | null;
  groupRef?: string | null;
}

export type Classifier = (kind: RecordKind, facts: RecordFacts) => Promise<Verdict>;

export const ISSUE: RecordKind = {
  noun: 'Issue',
  hostedBy: 'project',
  furtherSetting: { name: 'issuesPublic', reasonWhenOff: 'Issues are not public' },
  groupAddressedBy: 'fullPath',
};

export const MERGE_REQUEST: RecordKind = {
  noun: 'MR',
  hostedBy: 'project',
  furtherSetting: { name: 'mrsPublic', reasonWhenOff: 'MRs are not public' },
  groupAddressedBy: 'fullPath',
};

export const EPIC: RecordKind = {
  noun: 'Epic',
  hostedBy: 'group',
  groupAddressedBy: 'gid',
};

export const PROJECT: RecordKind = {
  noun: 'Project',
  hostedBy: 'project',
  groupAddressedBy: 'fullPath',
};

/** The order is owned here: each check answers from the cheapest fact that can settle it, and redacts once. */
export const classify = async (
  kind: RecordKind,
  facts: RecordFacts,
  projectInfoClient: ProjectInfoClient,
  groupInfoClient: GroupInfoClient,
): Promise<Verdict> => {
  if (facts.confidential) {
    return { isPrivate: true, reason: `${kind.noun} is confidential` };
  }

  if (kind.hostedBy === 'project') {
    if (!facts.projectPath) {
      return { isPrivate: true, reason: 'No project' };
    }
    const project = await projectInfoClient.projectPublicSettings(facts.projectPath, 'fullPath');
    // A project the run cannot prove public answers with every setting off, so this reason comes first.
    if (!project.projectPublic) {
      return { isPrivate: true, reason: 'Project is not public' };
    }
    if (kind.furtherSetting && !project[kind.furtherSetting.name]) {
      return { isPrivate: true, reason: kind.furtherSetting.reasonWhenOff };
    }
  } else if (!facts.groupRef) {
    // A kind with no project hangs off its group, so a missing one fails closed the same way.
    return { isPrivate: true, reason: 'No group' };
  }

  if (facts.groupRef) {
    const group = await groupInfoClient.isGroupVisible(facts.groupRef, kind.groupAddressedBy);
    if (!group.isVisible) {
      return { isPrivate: true, reason: group.reason };
    }
  }

  return { isPrivate: false, reason: `${kind.noun} is public` };
};

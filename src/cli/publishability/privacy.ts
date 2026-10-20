import type { GroupInfoClient } from '../groups/group_info_client';
import type { ProjectInfoClient } from '../projects/project_info_client';

export interface Verdict {
  isPrivate: boolean;
  reason: string;
}

export interface RecordKind {
  noun: 'Issue' | 'MR' | 'Epic' | 'Project' | 'Contribution';
  hostedBy: 'project' | 'group';
  furtherSetting?: {
    name: 'issuesPublic' | 'mrsPublic';
    reasonWhenOff: string;
  };
  groupAddressedBy: 'fullPath' | 'gid';
}

export interface RecordFacts {
  confidential: boolean;
  projectPath?: string | null;
  projectId?: string | null;
  groupRef?: string | null;
  projectVisibility?: string;
  groupVisibility?: string;
}

interface Hosting {
  id: string;
  fullPath: string;
  visibility: string;
  group?: { fullPath: string; visibility: string } | null;
}

export const inProject = (project: Hosting | undefined): Omit<RecordFacts, 'confidential'> => ({
  projectPath: project?.fullPath,
  projectId: project?.id,
  projectVisibility: project?.visibility,
  groupRef: project?.group?.fullPath,
  groupVisibility: project?.group?.visibility,
});

export interface Classifier {
  classifyAll(kind: RecordKind, facts: readonly RecordFacts[]): Promise<Verdict[]>;
}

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

export const CONTRIBUTION: RecordKind = {
  noun: 'Contribution',
  hostedBy: 'project',
  groupAddressedBy: 'fullPath',
};

export const classify = async (
  kind: RecordKind,
  facts: RecordFacts,
  projectInfoClient: Pick<ProjectInfoClient, 'projectPublicSettings'>,
  groupInfoClient: Pick<GroupInfoClient, 'isGroupVisible'>,
): Promise<Verdict> => {
  if (facts.confidential) {
    return { isPrivate: true, reason: `${kind.noun} is confidential` };
  }

  if (kind.hostedBy === 'project') {
    if (!facts.projectPath) {
      return { isPrivate: true, reason: 'No project' };
    }
    const project = await projectInfoClient.projectPublicSettings(facts.projectPath, facts.projectId ?? undefined);
    if (!project.projectPublic) {
      return { isPrivate: true, reason: 'Project is not public' };
    }
    if (kind.furtherSetting && !project[kind.furtherSetting.name]) {
      return { isPrivate: true, reason: kind.furtherSetting.reasonWhenOff };
    }
  } else if (!facts.groupRef) {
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

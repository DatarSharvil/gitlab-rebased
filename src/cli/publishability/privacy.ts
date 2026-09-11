import type { GroupInfoClient } from '../groups/group_info_client';
import type { ProjectInfoClient } from '../projects/project_info_client';

/** A computed privacy classification, and the one fact that settled it. Only a log line reads the reason. */
export interface Verdict {
  isPrivate: boolean;
  reason: string;
}

/** One of the four kinds of record a run classifies, and what the checks below need to know of it. */
export interface RecordKind {
  /** What a reason calls a record of this kind. */
  noun: 'Issue' | 'MR' | 'Epic' | 'Project';
  /**
   * Which missing reference fails this kind closed: an issue and a merge request hang off a
   * project, an epic off a group. A project is its own project.
   */
  hostedBy: 'project' | 'group';
  /**
   * The project setting that has to be on beyond the project being public at all, and the reason
   * to give when it is off. A project needs nothing beyond being public, and an epic has no
   * project to read a setting from.
   */
  furtherSetting?: {
    name: 'issuesPublic' | 'mrsPublic';
    reasonWhenOff: string;
  };
  /** How this kind refers to its group: an epic names one by gid, a project names its own by full path. */
  groupAddressedBy: 'fullPath' | 'gid';
}

/** What one record contributes to its own verdict. Everything else comes from the two clients. */
export interface RecordFacts {
  /**
   * Flagged confidential on the record itself. Required because a caller that forgot it would
   * publish the record; a merge request, which the API gives no such flag, answers a flat `false`.
   */
  confidential: boolean;
  projectPath?: string | null;
  groupRef?: string | null;
}

/**
 * `classify` with the two clients already bound. A module that only decides where a record goes
 * takes one of these rather than the clients, so it needs no transport to be tested.
 */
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

/**
 * The verdict on one record. The order is what this module owns: each check answers from the
 * cheapest fact that can settle it, so a kind never redacts for a reason its siblings would have
 * reported differently, and a record already redacted costs no further round trip.
 */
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
    // A project the run cannot prove public answers with every setting off, so this comes first:
    // it is the fact that explains the other two rather than a second way of stating them.
    if (!project.projectPublic) {
      return { isPrivate: true, reason: 'Project is not public' };
    }
    if (kind.furtherSetting && !project[kind.furtherSetting.name]) {
      return { isPrivate: true, reason: kind.furtherSetting.reasonWhenOff };
    }
  } else if (!facts.groupRef) {
    // A kind with no project hangs off its group, so a missing one is what a missing project is
    // for the other two. A project need not be in a group at all.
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

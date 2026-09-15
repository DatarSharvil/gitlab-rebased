import { isCollaborator } from '../figures/people';

export interface ReviewedCollaboration {
  authorUsername: string;
  commitCounts: { author: string; numberOfCommits: number }[];
  projectId: string;
  projectName: string;
  projectFullPath: string;
}

export interface ProjectCollaboration<MergeRequest> {
  projectName: string;
  projectFullPath: string;
  mergeRequests: { mr: MergeRequest; collaborators: string[] }[];
}

// What the stacked chart has room for.
const RANKED_PROJECTS = 10;

export const projectCollaborations = <MergeRequest extends ReviewedCollaboration>(
  mergeRequests: MergeRequest[],
  reader: string,
): ProjectCollaboration<MergeRequest>[] => {
  const projects = new Map<string, ProjectCollaboration<MergeRequest>>();

  for (const mr of mergeRequests) {
    // Names, not commit counts: this island bins by how many people worked on one and quotes no per-person figure.
    const collaborators = new Set<string>();
    if (isCollaborator(mr.authorUsername, reader)) {
      collaborators.add(mr.authorUsername);
    }
    for (const commit of mr.commitCounts) {
      if (isCollaborator(commit.author, reader)) {
        collaborators.add(commit.author);
      }
    }

    const grouped = { mr, collaborators: [...collaborators] };
    const project = projects.get(mr.projectId);
    if (project) {
      project.mergeRequests.push(grouped);
    } else {
      projects.set(mr.projectId, {
        projectName: mr.projectName,
        projectFullPath: mr.projectFullPath,
        mergeRequests: [grouped],
      });
    }
  }

  for (const project of projects.values()) {
    project.mergeRequests.sort((a, b) => b.collaborators.length - a.collaborators.length);
  }

  return [...projects.values()]
    .sort((a, b) => b.mergeRequests.length - a.mergeRequests.length)
    .slice(0, RANKED_PROJECTS);
};

const collaborationsIn = <MergeRequest>(projects: ProjectCollaboration<MergeRequest>[]) =>
  projects.flatMap((project) => project.mergeRequests);

export interface CollaborationTotals {
  mergeRequests: number;
  collaborators: number;
  collaboratorsPerMergeRequest: number;
}

export const collaborationTotals = <MergeRequest>(
  projects: ProjectCollaboration<MergeRequest>[],
): CollaborationTotals => {
  const collaborations = collaborationsIn(projects);
  const named = collaborations.reduce((total, { collaborators }) => total + collaborators.length, 0);

  return {
    mergeRequests: collaborations.length,
    collaborators: new Set(collaborations.flatMap(({ collaborators }) => collaborators)).size,
    collaboratorsPerMergeRequest: collaborations.length === 0 ? 0 : named / collaborations.length,
  };
};

export const largestCollaboration = <MergeRequest>(projects: ProjectCollaboration<MergeRequest>[]): number =>
  collaborationsIn(projects).reduce((most, { collaborators }) => Math.max(most, collaborators.length), 0);

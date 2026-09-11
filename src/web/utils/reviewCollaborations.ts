import { isCollaborator } from '../figures/people';

/**
 * Who worked together on the merge requests the reader reviewed, grouped by project, lifted out of
 * the island so a test can reach it: no island is mounted by any suite, so a fold that counted the
 * wrong population would be caught by nothing otherwise.
 */

/** What this island reads of a merge request; everything else a record carries is for a nested list. */
export interface ReviewedCollaboration {
  authorUsername: string;
  commitCounts: { author: string; numberOfCommits: number }[];
  projectId: string;
  projectName: string;
  projectFullPath: string;
}

/** One project, and who collaborated on each merge request the reader reviewed in it. */
export interface ProjectCollaboration<MergeRequest> {
  projectName: string;
  projectFullPath: string;
  mergeRequests: { mr: MergeRequest; collaborators: string[] }[];
}

/** How many projects the stacked chart has room for. */
const RANKED_PROJECTS = 10;

/**
 * Who collaborated on each merge request the reader reviewed, grouped under its project: the
 * author, whose work it was, and whoever else committed to it.
 *
 * Names rather than commit counts, because this island bins merge requests by how many people
 * worked on one and quotes no figure per person.
 */
export const projectCollaborations = <MergeRequest extends ReviewedCollaboration>(
  mergeRequests: MergeRequest[],
  reader: string,
): ProjectCollaboration<MergeRequest>[] => {
  const projects = new Map<string, ProjectCollaboration<MergeRequest>>();

  for (const mr of mergeRequests) {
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

/** What the sentence above the stacked chart quotes. */
export interface CollaborationTotals {
  mergeRequests: number;
  collaborators: number;
  collaboratorsPerMergeRequest: number;
}

/** The three figures over the grouping, the last of them defined where there is nothing to average. */
export const collaborationTotals = <MergeRequest>(
  projects: ProjectCollaboration<MergeRequest>[],
): CollaborationTotals => {
  const collaborations = collaborationsIn(projects);
  const named = collaborations.reduce((total, { collaborators }) => total + collaborators.length, 0);

  return {
    mergeRequests: collaborations.length,
    collaborators: new Set(collaborations.flatMap(({ collaborators }) => collaborators)).size,
    // Reviewing nothing leaves no average to take, rather than a division by no merge requests.
    collaboratorsPerMergeRequest: collaborations.length === 0 ? 0 : named / collaborations.length,
  };
};

/** The most people on any one merge request, which is how many bars the chart stacks. */
export const largestCollaboration = <MergeRequest>(projects: ProjectCollaboration<MergeRequest>[]): number =>
  collaborationsIn(projects).reduce((most, { collaborators }) => Math.max(most, collaborators.length), 0);

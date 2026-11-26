import { z } from 'zod';
import { A_FIELD, listOf, text } from '~/shared/bounds';
import type { ProjectInfo } from '../projects/project_info';
import { type Bucketing, open, schemasOf, shared } from '../publishability/buckets';
import { CONTRIBUTION, inProject } from '../publishability/privacy';

export const CONTRIBUTION_ACTIONS = [
  'pushed',
  'issueOpened',
  'issueClosed',
  'mergeRequestOpened',
  'mergeRequestMerged',
  'mergeRequestClosed',
  'approved',
  'commented',
  'design',
] as const;

export type ContributionAction = (typeof CONTRIBUTION_ACTIONS)[number];

export interface Contribution {
  action: ContributionAction;
  createdAt: string;
  restricted: boolean;
  project: ProjectInfo | undefined;
}

const FIELDS = {
  createdAt: shared(text(A_FIELD)),
  action: shared(z.literal(CONTRIBUTION_ACTIONS)),
  projectId: open(text(A_FIELD)),
  projectName: open(text(A_FIELD)),
  projectFullPath: open(text(A_FIELD)),
};

export const CONTRIBUTIONS: Bucketing<Contribution, typeof FIELDS> = {
  kind: CONTRIBUTION,
  fields: FIELDS,
  facts: ({ restricted, project }) => ({
    confidential: restricted,
    ...inProject(project && { ...project, id: project.projectId }),
  }),
  subject: ({ action, createdAt, project }, ref) => `${action} contribution ${ref(project?.fullPath)} ${createdAt}`,
  shared: ({ action, createdAt }) => ({ action, createdAt }),
  publish: ({ project }) => {
    if (!project) throw new Error('A contribution in no project has no public verdict to publish it on');
    return { projectId: project.projectId, projectName: project.name, projectFullPath: project.fullPath };
  },
  redact: () => ({}),
};

export const { open: publicContributionSchema, redacted: privateContributionSchema } = schemasOf(CONTRIBUTIONS);

export const contributionsSchema = z
  .object({
    publicContributions: listOf(publicContributionSchema),
    privateContributions: listOf(privateContributionSchema),
  })
  .strict();

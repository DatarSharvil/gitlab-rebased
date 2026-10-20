import { z } from 'zod';
import { A_FIELD, listOf, text } from '~/shared/bounds';
import type { ProjectInfo } from '../projects/project_info';
import { type Bucketing, schemasOf, shared } from '../publishability/buckets';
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
  publish: () => ({}),
  redact: () => ({}),
};

const { open: contributionSchema } = schemasOf(CONTRIBUTIONS);

export const contributionsSchema = z
  .object({
    publicContributions: listOf(contributionSchema),
    privateContributions: listOf(contributionSchema),
  })
  .strict();

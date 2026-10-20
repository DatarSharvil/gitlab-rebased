import { z } from 'zod';
import { A_FIELD, A_JOB_TITLE, AN_ADDRESS, AN_ORGANIZATION, count, listOf, text } from '~/shared/bounds';
import { type Bucketing, open, schemasOf } from '../publishability/buckets';
import { inProject, PROJECT } from '../publishability/privacy';
import type { StarredProject } from './user_details_fetch';

const FIELDS = { name: open(text(A_FIELD)), fullPath: open(text(A_FIELD)) };

export const STARRED_PROJECTS: Bucketing<StarredProject, typeof FIELDS> = {
  kind: PROJECT,
  fields: FIELDS,
  facts: (project) => ({ confidential: false, ...inProject(project) }),
  subject: (project, ref) => `starred project ${ref(project.fullPath)}`,
  shared: () => ({}),
  publish: ({ name, fullPath }) => ({ name, fullPath }),
  redact: () => ({}),
};

export const userDetailsOutputSchema = z
  .object({
    users: listOf(
      z
        .object({
          username: text(A_FIELD),
          bio: text(A_FIELD).nullable(),
          avatarUrl: text(AN_ADDRESS).nullable(),
          createdAt: text(A_FIELD),
          groupCount: count.nullable(),
          jobTitle: text(A_JOB_TITLE).nullable(),
          organization: text(AN_ORGANIZATION).nullable(),
          starredProjects: listOf(schemasOf(STARRED_PROJECTS).open),
        })
        .strict(),
    ),
  })
  .strict();

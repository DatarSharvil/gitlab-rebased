import { z } from 'zod';
import { A_FIELD, AN_ADDRESS, listOf, text } from '~/shared/bounds';
import { type Bucketing, open, schemasOf, shared } from '../publishability/buckets';
import { AWARD } from '../publishability/privacy';

/** `Achievements::Achievement` validates a description at 1024 characters. */
const A_DESCRIPTION = 1024;

export interface Award {
  createdAt: string;
  showOnProfile: boolean;
  name: string;
  description: string | null;
  avatarUrl: string | null;
  group: { fullPath: string; visibility: string | null } | null;
}

const FIELDS = {
  createdAt: shared(text(A_FIELD)),
  showOnProfile: open(z.literal(true)),
  name: open(text(A_FIELD)),
  description: open(text(A_DESCRIPTION).nullable()),
  avatarUrl: open(text(AN_ADDRESS).nullable()),
  groupFullPath: open(text(A_FIELD)),
};

export const AWARDS: Bucketing<Award, typeof FIELDS> = {
  kind: AWARD,
  fields: FIELDS,
  facts: ({ showOnProfile, group }) => ({
    confidential: !showOnProfile,
    groupRef: group?.fullPath,
    groupVisibility: group?.visibility ?? undefined,
  }),
  subject: ({ createdAt, group }, ref) => `award ${ref(group?.fullPath)} ${createdAt}`,
  shared: ({ createdAt }) => ({ createdAt }),
  publish: ({ showOnProfile, name, description, avatarUrl, group }) => ({
    showOnProfile: showOnProfile as true,
    name,
    description,
    avatarUrl,
    groupFullPath: (group as NonNullable<Award['group']>).fullPath,
  }),
  redact: () => ({}),
};

const { open: publicAwardSchema, redacted: privateAwardSchema } = schemasOf(AWARDS);

export const awardsSchema = z
  .object({
    publicAwards: listOf(publicAwardSchema),
    privateAwards: listOf(privateAwardSchema),
  })
  .strict();

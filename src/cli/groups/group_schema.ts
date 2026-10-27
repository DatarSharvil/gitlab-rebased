import { z } from 'zod';

const groupSchema = z
  .object({
    id: z.string(),
    fullPath: z.string(),
    visibility: z.enum(['public', 'internal', 'private']),
  })
  .strict();

export const groupsSchema = z
  .object({
    groups: z.array(groupSchema),
  })
  .strict();

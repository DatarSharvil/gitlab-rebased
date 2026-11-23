import { z } from 'zod';
import { A_FIELD, AN_ADDRESS, text } from '~/shared/bounds';
import { httpUrlSchema } from '~/shared/httpUrlSchema';

export const userInfoSchema = z
  .object({
    // A username can be released and re-registered, so it is the id that says which person this is.
    id: text(A_FIELD),
    username: text(A_FIELD),
    name: text(A_FIELD),
    avatarUrl: text(AN_ADDRESS).nullable(),
    webUrl: httpUrlSchema,
    joinedAt: text(A_FIELD),
    bio: text(A_FIELD),
  })
  .strict();

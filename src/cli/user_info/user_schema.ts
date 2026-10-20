import { z } from 'zod';
import { A_FIELD, A_JOB_TITLE, AN_ADDRESS, AN_ORGANIZATION, count, listOf, text } from '~/shared/bounds';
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
        })
        .strict(),
    ),
  })
  .strict();

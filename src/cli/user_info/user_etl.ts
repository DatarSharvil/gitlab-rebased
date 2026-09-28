import { z } from 'zod';
import { A_FIELD, AN_ADDRESS, text } from '~/shared/bounds';
import { instanceAvatarUrl } from '~/shared/handleAvatarUrl';
import { httpUrlSchema } from '~/shared/httpUrlSchema';
import { ETLProcessor } from '../run/etl_processor';
import { type GitLabUserDetails, userProfileQuery } from './user_fetch';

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

export class UserETLProcessor extends ETLProcessor<GitLabUserDetails, z.infer<typeof userInfoSchema>> {
  readonly takes = [] as const;

  readonly gathers = { set: 'user_info', schema: userInfoSchema } as const;

  protected async extract(): Promise<GitLabUserDetails> {
    return this.client.fetchGql<GitLabUserDetails>(userProfileQuery, {
      username: this.config.username,
    });
  }

  protected async transform(data: GitLabUserDetails): Promise<z.infer<typeof userInfoSchema>> {
    return {
      id: data.user.id,
      username: data.user.username,
      name: data.user.name,
      avatarUrl: instanceAvatarUrl(data.user.avatarUrl, this.config.instanceUrl),
      webUrl: data.user.webUrl,
      joinedAt: data.user.createdAt,
      bio: data.user.bio,
    };
  }
}

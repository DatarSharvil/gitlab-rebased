import { z } from 'zod';
import { instanceAvatarUrl } from '~/shared/handleAvatarUrl';
import { httpUrlSchema } from '~/shared/httpUrlSchema';
import { ETLProcessor } from '../etl_processor';
import { type GitLabUserDetails, query } from '../user_info/user_fetch';

export const userInfoSchema = z
  .object({
    // A username can be released and re-registered, so it is the id that says which person this is.
    id: z.string(),
    username: z.string(),
    name: z.string(),
    avatarUrl: z.string().nullable(),
    webUrl: httpUrlSchema,
    joinedAt: z.string(),
    bio: z.string(),
  })
  .strict();

export class UserETLProcessor extends ETLProcessor<GitLabUserDetails, z.infer<typeof userInfoSchema>> {
  protected getProcessorName(): string {
    return 'user_info';
  }

  protected getSchema(): z.ZodObject {
    return userInfoSchema;
  }

  protected async extract(): Promise<GitLabUserDetails> {
    return this.client.fetchGql<GitLabUserDetails>(query, {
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

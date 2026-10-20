import type { z } from 'zod';
import { instanceAvatarUrl } from '~/shared/handleAvatarUrl';
import { ETLProcessor } from '../run/etl_processor';
import { type GitLabUserDetails, userProfileQuery } from './user_fetch';
import type { userInfoSchema } from './user_schema';

export class UserETLProcessor extends ETLProcessor<GitLabUserDetails, z.infer<typeof userInfoSchema>> {
  readonly takes = [] as const;

  readonly gathers = 'user_info' as const;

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

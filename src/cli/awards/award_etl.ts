import type { z } from 'zod';
import { instanceAvatarUrl } from '~/shared/handleAvatarUrl';
import { ETLProcessor } from '../run/etl_processor';
import { AWARDS, type Award, type awardsSchema } from './award_bucketing';
import { type AwardNode, type UserAwardsResponse, userAwardsQuery } from './award_fetch';

export class AwardETLProcessor extends ETLProcessor<Award[], z.infer<typeof awardsSchema>> {
  readonly takes = ['probed_capabilities'] as const;

  readonly gathers = 'awards' as const;

  protected async extract(): Promise<Award[]> {
    if (!this.take('probed_capabilities').achievements) return [];

    const nodes = await this.client.drainConnection<UserAwardsResponse, AwardNode>(
      userAwardsQuery,
      { username: this.config.username },
      (response) => response.user?.userAchievements,
    );

    return this.upToAList(nodes).map(({ createdAt, showOnProfile, achievement }) => ({
      createdAt,
      showOnProfile,
      name: achievement.name,
      description: achievement.description,
      avatarUrl: instanceAvatarUrl(achievement.avatarUrl, this.config.instanceUrl),
      group: achievement.namespace,
    }));
  }

  protected async transform(awards: Award[]): Promise<z.infer<typeof awardsSchema>> {
    const { publicBucket, privateBucket } = await this.buckets(awards, AWARDS);

    return { publicAwards: publicBucket, privateAwards: privateBucket };
  }
}

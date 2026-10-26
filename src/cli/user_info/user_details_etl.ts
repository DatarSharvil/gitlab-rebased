import type { z } from 'zod';
import { instanceAvatarUrl } from '~/shared/handleAvatarUrl';
import { CONNECTION_PAGE } from '../client';
import type { mergeRequestsSchema } from '../merge_request/merge_request_bucketing';
import { AUTHORED_MRS, REVIEWED_MRS } from '../merge_request/merge_request_variants';
import { askedInBatches, type BatchQuery } from '../run/batching';
import { ETLProcessor } from '../run/etl_processor';
import { type Profile, type UserDetailsResponse, userDetailsQuery } from './user_details_fetch';
import type { userDetailsOutputSchema } from './user_schema';

const PROFILES: BatchQuery<string, UserDetailsResponse, Profile> = {
  // Under gitlab.com's 250 at any batch, and a hundred answered in ten seconds. Measured 2026-10-20.
  atOnce: CONNECTION_PAGE,
  ask: (usernames) => ({ query: userDetailsQuery, variables: { usernames } }),
  read: ({ users }) => users.nodes,
};

export class UserDetailsETLProcessor extends ETLProcessor<Profile[], z.infer<typeof userDetailsOutputSchema>> {
  readonly takes = ['issues', 'epics', REVIEWED_MRS.file, AUTHORED_MRS.file] as const;

  readonly gathers = 'user_details' as const;

  #collectUniqueUsernames(): Set<string> {
    const uniqueUsernames = new Set<string>();

    const issuesData = this.take('issues');
    const epicsData = this.take('epics');

    const processMRs = (mrs: z.infer<typeof mergeRequestsSchema>) => {
      for (const mr of mrs.publicMergeRequests) {
        uniqueUsernames.add(mr.authorUsername);
        for (const username of mr.reviewerUsernames) {
          uniqueUsernames.add(username);
        }
        for (const commitCount of mr.commitCounts) {
          uniqueUsernames.add(commitCount.author);
        }
        for (const commentCount of mr.commentCounts) {
          uniqueUsernames.add(commentCount.author);
        }
      }
    };

    processMRs(this.take(REVIEWED_MRS.file));
    processMRs(this.take(AUTHORED_MRS.file));

    for (const issue of issuesData.publicIssues) {
      if (issue.authorUsername) {
        uniqueUsernames.add(issue.authorUsername);
      }
      for (const username of issue.assigneeUsernames) {
        uniqueUsernames.add(username);
      }
      for (const commentCount of issue.commentCounts) {
        uniqueUsernames.add(commentCount.author);
      }
    }

    for (const epic of epicsData.publicEpics) {
      uniqueUsernames.add(epic.authorUsername);
      for (const commentCount of epic.commentCounts) {
        uniqueUsernames.add(commentCount.author);
      }
    }

    return uniqueUsernames;
  }

  protected async extract(): Promise<Profile[]> {
    const uniqueUsernames = this.#collectUniqueUsernames();
    this.logger.info(`Found ${uniqueUsernames.size} unique usernames`);

    return askedInBatches(this.asking, PROFILES, this.upToAList(Array.from(uniqueUsernames).sort()));
  }

  protected async transform(profiles: Profile[]): Promise<z.infer<typeof userDetailsOutputSchema>> {
    return {
      users: profiles.map((user) => ({
        username: user.username,
        bio: user.bio,
        avatarUrl: instanceAvatarUrl(user.avatarUrl, this.config.instanceUrl),
        createdAt: user.createdAt,
        groupCount: user.groupCount,
        jobTitle: user.jobTitle,
        organization: user.organization,
      })),
    };
  }
}

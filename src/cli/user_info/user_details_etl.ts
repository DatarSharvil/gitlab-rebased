import type { z } from 'zod';
import { instanceAvatarUrl } from '~/shared/handleAvatarUrl';
import { CONNECTION_PAGE } from '../client';
import type { mergeRequestsSchema } from '../merge_request/merge_request_bucketing';
import { AUTHORED_MRS, REVIEWED_MRS } from '../merge_request/merge_request_variants';
import { askedInBatches, type BatchQuery } from '../run/batching';
import { ETLProcessor } from '../run/etl_processor';
import { STARRED_PROJECTS, type userDetailsOutputSchema } from './user_details_bucketing';
import { type StarredProject, type UserDetailsResponse, userDetailsQuery } from './user_details_fetch';

type Profile = UserDetailsResponse['users']['nodes'][number];

type Collaborator = Profile & {
  starred: StarredProject[];
};

const PROFILES: BatchQuery<string, UserDetailsResponse, Profile> = {
  // Scores 83 of gitlab.com's 250 at any batch, and a hundred answered in ten seconds. Measured 2026-10-20.
  atOnce: CONNECTION_PAGE,
  ask: (usernames) => ({ query: userDetailsQuery, variables: { usernames, after: null } }),
  read: ({ users }) => users.nodes,
};

type UserDetailsData = {
  collaborators: Collaborator[];
};

export class UserDetailsETLProcessor extends ETLProcessor<UserDetailsData, z.infer<typeof userDetailsOutputSchema>> {
  readonly takes = ['issues', 'epics', REVIEWED_MRS.file, AUTHORED_MRS.file] as const;

  readonly gathers = 'user_details' as const;

  #collectUniqueUsernames(): Set<string> {
    const uniqueUsernames = new Set<string>([this.config.username]);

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
      for (const username of epic.participantUsernames) {
        uniqueUsernames.add(username);
      }
      for (const commentCount of epic.commentCounts) {
        uniqueUsernames.add(commentCount.author);
      }
    }

    return uniqueUsernames;
  }

  protected async extract(): Promise<UserDetailsData> {
    const uniqueUsernames = this.#collectUniqueUsernames();
    this.logger.info(`Found ${uniqueUsernames.size} unique usernames`);

    const profiles = await askedInBatches(this.asking, PROFILES, Array.from(uniqueUsernames).sort());

    const collaborators = await Promise.all(
      profiles.map(async (user) => ({
        ...user,
        starred: await this.client.completeConnection<UserDetailsResponse, StarredProject>(
          user.starredProjects,
          userDetailsQuery,
          { usernames: [user.username] },
          (response) => response.users.nodes[0]?.starredProjects,
        ),
      })),
    );

    return { collaborators };
  }

  protected async transform(data: UserDetailsData): Promise<z.infer<typeof userDetailsOutputSchema>> {
    const reader = data.collaborators.find((user) => user.username === this.config.username);
    if (reader === undefined) {
      this.logger.warning(
        'No profile came back for the reader, so no star can be shared and the panel drawing them will be empty',
      );
    }

    const { publicBucket } = await this.buckets(reader?.starred ?? [], STARRED_PROJECTS);
    const publishable = new Map(publicBucket.map((project) => [project.fullPath, project]));

    const users = data.collaborators.map((user) => ({
      username: user.username,
      bio: user.bio,
      avatarUrl: instanceAvatarUrl(user.avatarUrl, this.config.instanceUrl),
      createdAt: user.createdAt,
      groupCount: user.groupCount,
      jobTitle: user.jobTitle,
      organization: user.organization,
      starredProjects: user.starred.flatMap(({ fullPath }) => publishable.get(fullPath) ?? []),
    }));

    return {
      users,
    };
  }
}

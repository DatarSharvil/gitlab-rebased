import { z } from 'zod';
import { A_FIELD, A_JOB_TITLE, AN_ADDRESS, AN_ORGANIZATION, count, listOf, text } from '~/shared/bounds';
import { instanceAvatarUrl } from '~/shared/handleAvatarUrl';
import type { mergeRequestsSchema } from '../merge_request/merge_request_etl';
import { AUTHORED_MRS, REVIEWED_MRS } from '../merge_request/merge_request_variants';
import { PROJECT } from '../publishability/privacy';
import { ETLProcessor } from '../run/etl_processor';
import { type StarredProject, type UserDetailsResponse, userDetailsQuery } from './user_details_fetch';

const starredProjectSchema = z
  .object({
    name: text(A_FIELD),
    fullPath: text(A_FIELD),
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
          starredProjects: listOf(starredProjectSchema),
        })
        .strict(),
    ),
  })
  .strict();

type Collaborator = UserDetailsResponse['users']['nodes'][number] & {
  starred: StarredProject[];
};

type UserDetailsData = {
  usernames: Set<string>;
  collaborators: Collaborator[];
};

export class UserDetailsETLProcessor extends ETLProcessor<UserDetailsData, z.infer<typeof userDetailsOutputSchema>> {
  readonly takes = ['issues', 'epics', REVIEWED_MRS.file, AUTHORED_MRS.file] as const;

  readonly gathers = { set: 'user_details', schema: userDetailsOutputSchema } as const;

  #collectUniqueUsernames(): Set<string> {
    // The reader is seeded: every star list is taken against theirs, and the records below may not name them.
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

    const usernamesArray = Array.from(uniqueUsernames).sort();
    const batchSize = 10;
    const batches: string[][] = [];
    for (let i = 0; i < usernamesArray.length; i += batchSize) {
      batches.push(usernamesArray.slice(i, i + batchSize));
    }

    const responses = await Promise.all(
      batches.map((batch) => {
        this.logger.safe(`Fetching user details for batch: ${batch.join(', ')}`);
        return this.client.fetchGql<UserDetailsResponse>(userDetailsQuery, { usernames: batch, after: null });
      }),
    );

    // In the order the batches were asked for: this file is compared byte for byte against a committed capture.
    const collaborators = await Promise.all(
      responses
        .flatMap((response) => response.users.nodes)
        .map(async (user) => ({
          ...user,
          starred: await this.client.completeConnection<UserDetailsResponse, StarredProject>(
            user.starredProjects,
            userDetailsQuery,
            { usernames: [user.username] },
            (response) => response.users.nodes[0]?.starredProjects,
          ),
        })),
    );

    return { usernames: uniqueUsernames, collaborators };
  }

  protected async transform(data: UserDetailsData): Promise<z.infer<typeof userDetailsOutputSchema>> {
    const reader = data.collaborators.find((user) => user.username === this.config.username);
    if (reader === undefined) {
      this.logger.warning(
        'No profile came back for the reader, so no star can be shared and the panel drawing them will be empty',
      );
    }

    const readerStars = new Set(reader?.starred.map(({ fullPath }) => fullPath));
    // Fetched whole: the stars ride along on the profile query, and asking for fewer would bound the reader's (!189).
    const bothStarred = (user: Collaborator) => user.starred.filter(({ fullPath }) => readerStars.has(fullPath));

    // The verdict below addresses a project by path and reads what this cached, so the prefetch comes first.
    await this.projectInfoClient.prefetchProjectsByProjectId(
      data.collaborators.flatMap((user) => bothStarred(user).map((project) => project.id)),
    );

    // In the order the profiles came back, not the order their stars settled; a reshuffled file buries real changes.
    const users = await Promise.all(
      data.collaborators.map(async (user) => {
        const starredProjects = await Promise.all(
          bothStarred(user).map(async (project) => {
            const group = project.group;
            const { isPrivate } = await this.verdict(PROJECT, {
              confidential: false,
              projectPath: project.fullPath,
              groupRef: group?.fullPath,
            });

            if (isPrivate || project.visibility !== 'public' || (group && group.visibility !== 'public')) {
              return null;
            }

            return {
              name: project.name,
              fullPath: project.fullPath,
            };
          }),
        );

        return {
          username: user.username,
          bio: user.bio,
          avatarUrl: instanceAvatarUrl(user.avatarUrl, this.config.instanceUrl),
          createdAt: user.createdAt,
          groupCount: user.groupCount,
          jobTitle: user.jobTitle,
          organization: user.organization,
          starredProjects: starredProjects.filter((p): p is z.infer<typeof starredProjectSchema> => p !== null),
        };
      }),
    );

    return {
      users,
    };
  }
}

import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { instanceAvatarUrl } from '~/shared/handleAvatarUrl';
import type { epicsSchema } from '../epics/epics_etl';
import { ETLProcessor } from '../etl_processor';
import type { issuesSchema } from '../issues/issue_etl';
import type { mergeRequestsSchema } from '../merge_request/merge_request_etl';
import { AUTHORED_MRS, REVIEWED_MRS } from '../merge_request/merge_request_variants';
import { PROJECT } from '../publishability/privacy';
import { type StarredProject, type UserDetailsResponse, userDetailsQuery } from './user_details_fetch';

const starredProjectSchema = z
  .object({
    name: z.string(),
    fullPath: z.string(),
  })
  .strict();

export const userDetailsOutputSchema = z
  .object({
    users: z.array(
      z
        .object({
          username: z.string(),
          bio: z.string().nullable(),
          avatarUrl: z.string().nullable(),
          createdAt: z.string(),
          groupCount: z.number().nullable(),
          jobTitle: z.string().nullable(),
          organization: z.string().nullable(),
          starredProjects: z.array(starredProjectSchema),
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
  protected getProcessorName(): string {
    return 'user_details';
  }

  protected getSchema(): z.ZodObject {
    return userDetailsOutputSchema;
  }

  async #collectUniqueUsernames(): Promise<Set<string>> {
    // The reader is seeded: every star list is taken against theirs, and the files below may not name them.
    const uniqueUsernames = new Set<string>([this.config.username]);

    const [reviewedMRs, authoredMRs, issues, epics] = await Promise.all([
      readFile(`${this.config.outputPath}/${REVIEWED_MRS.file}.json`, 'utf-8'),
      readFile(`${this.config.outputPath}/${AUTHORED_MRS.file}.json`, 'utf-8'),
      readFile(`${this.config.outputPath}/issues.json`, 'utf-8'),
      readFile(`${this.config.outputPath}/epics.json`, 'utf-8'),
    ]);

    const reviewedMRsData = JSON.parse(reviewedMRs) as z.infer<typeof mergeRequestsSchema>;
    const authoredMRsData = JSON.parse(authoredMRs) as z.infer<typeof mergeRequestsSchema>;
    const issuesData = JSON.parse(issues) as z.infer<typeof issuesSchema>;
    const epicsData = JSON.parse(epics) as z.infer<typeof epicsSchema>;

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

    processMRs(reviewedMRsData);
    processMRs(authoredMRsData);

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
    const uniqueUsernames = await this.#collectUniqueUsernames();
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
      this.logger.warning('No profile came back for the reader, so no star can be shared and the panel drawing them will be empty'); // prettier-ignore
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

            // The verdict already fails closed; this narrows it to the raw facts.
            // A star it cannot publish is dropped: a profile naming it would publish somebody else's reading list.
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

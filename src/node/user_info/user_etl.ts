import { z } from 'zod';
import { formatAvatarUrl } from '../../shared/handleAvatarUrl';
import { httpUrlSchema } from '../../shared/httpUrlSchema';
import { ETLProcessor } from '../etl_processor';
import { type GitLabUserDetails, query } from '../user_info/user_fetch';

const userProjectSchema = z.object({
  projectName: z.string(),
  projectPath: z.string(),
  visibility: z.literal('public'),
  commitCount: z.number(),
  accessLevel: z.enum(['OWNER', 'MAINTAINER', 'DEVELOPER']),
  groupVisibility: z.enum(['public']).nullable().optional(),
  groupName: z.string().nullable().optional(),
  groupPath: z.string().nullable().optional(),
});

export const userInfoSchema = z.object({
  username: z.string(),
  name: z.string(),
  publicEmail: z.string(),
  avatarUrl: z.string(),
  webUrl: httpUrlSchema,
  joinedAt: z.string(),
  bio: z.string(),
  userProjects: z.array(userProjectSchema),
});

type ProjectData = {
  projectName: string;
  projectPath: string;
  visibility: 'public';
  commitCount: number;
  accessLevel: 'OWNER' | 'MAINTAINER' | 'DEVELOPER';
  groupVisibility?: 'public';
  groupName: string | null;
  groupPath: string | null;
};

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
    const memberships = data.user.projectMemberships.nodes.filter(
      (project) =>
        project.accessLevel.stringValue === 'OWNER' ||
        project.accessLevel.stringValue === 'MAINTAINER' ||
        project.accessLevel.stringValue === 'DEVELOPER',
    );

    const userProjectsData: ProjectData[] = [];

    await Promise.all(
      memberships.map(async (project) => {
        const projectInfo = await this.projectInfoClient.projectPublicSettings(project.project.fullPath, 'fullPath');
        if (!projectInfo.projectPublic) {
          return;
        }

        if (project.project.group) {
          const groupVisibility = await this.groupInfoClient.isGroupVisible(project.project.group.fullPath, 'fullPath');
          if (!groupVisibility.isVisible) {
            return;
          }
        }

        userProjectsData.push({
          projectName: project.project.name,
          projectPath: project.project.fullPath,
          visibility: 'public' as const,
          commitCount: project.project.statistics?.commitCount ?? 0,
          accessLevel: project.accessLevel.stringValue as 'OWNER' | 'MAINTAINER' | 'DEVELOPER',
          groupVisibility: project.project.group?.visibility as 'public' | undefined,
          groupName: project.project.group?.name ?? null,
          groupPath: project.project.group?.fullPath ?? null,
        });
      }),
    );

    return {
      username: data.user.username,
      name: data.user.name,
      publicEmail: data.user.publicEmail,
      avatarUrl: formatAvatarUrl(data.user.avatarUrl, this.config.instanceUrl) ?? '',
      webUrl: data.user.webUrl,
      joinedAt: data.user.createdAt,
      bio: data.user.bio,
      userProjects: userProjectsData.sort((a, b) => b.commitCount - a.commitCount),
    };
  }
}

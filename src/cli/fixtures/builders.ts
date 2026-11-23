import { faker } from '@faker-js/faker';
import type { z } from 'zod';
import type { RunCapabilities } from '~/shared/capabilities';
import type { awardsSchema } from '../awards/award_bucketing';
import type { ContributionAction, contributionsSchema } from '../contributions/contribution_bucketing';
import { EPICS, type epicsSchema, type UniqueEpic } from '../epics/epics_bucketing';
import { ISSUES, type issuesSchema, type UniqueIssue } from '../issues/issue_bucketing';
import {
  MERGE_REQUESTS,
  type mergeRequestsSchema,
  type reviewedMergeRequestsSchema,
} from '../merge_request/merge_request_bucketing';
import type { MergeRequest } from '../merge_request/merge_request_fetch';
import { bucket } from '../publishability/buckets';
import { EVERYTHING_PUBLIC } from '../testing/classifier';
import { withinBound } from '../testing/connections';
import type { userInfoSchema } from '../user_info/user_schema';
import {
  activityTimestamp,
  earlierTimestamp,
  type FixtureProject,
  type FixtureWorld,
  filePath,
  laterTimestamp,
  pickCollaborators,
  pickLabels,
  pickMilestone,
  pickPipelineStatus,
  pickProject,
  title,
} from './world';

type MergeRequests = z.infer<typeof mergeRequestsSchema>;
type ReviewedMergeRequests = z.infer<typeof reviewedMergeRequestsSchema>;
type Issues = z.infer<typeof issuesSchema>;
type Epics = z.infer<typeof epicsSchema>;
type Contributions = z.infer<typeof contributionsSchema>;
type Awards = z.infer<typeof awardsSchema>;
type MrType = 'Authored' | 'Reviewed' | 'Assigned';

export type FixtureBundle = {
  run_capabilities: RunCapabilities;
  user_info: z.infer<typeof userInfoSchema>;
  epics: Epics;
  issues: Issues;
  assigned_merge_requests: MergeRequests;
  reviewed_merge_requests: ReviewedMergeRequests;
  authored_merge_requests: MergeRequests;
  contributions: Contributions;
  awards: Awards;
};

const VOLUMES = {
  authoredMergeRequests: 138,
  reviewedMergeRequests: 94,
  assignedMergeRequests: 47,
  issues: 176,
  epics: 19,
  comments: 240,
  pushes: 160,
} as const;

const PRIVATE_SHARE = 0.3;

const visibilityOf = (world: FixtureWorld): 'public' | 'private' =>
  faker.datatype.boolean({ probability: world.capabilities.privateWork ? PRIVATE_SHARE : 0 }) ? 'private' : 'public';

const titled = (titles: string[]) => withinBound(titles.map((title) => ({ title })));

const named = (usernames: string[]) => withinBound(usernames.map((username) => ({ username })));

const times = <T>(count: number, build: (index: number) => T): T[] =>
  Array.from({ length: count }, (_, index) => build(index));

class Ids {
  #next = new Map<string, number>();

  gid(kind: string): string {
    const value = (this.#next.get(kind) ?? 0) + 1;
    this.#next.set(kind, value);
    return `gid://gitlab/${kind}/${value}`;
  }
}

const iidOf = (gid: string): string => gid.split('/').pop() ?? '1';

const participants = (world: FixtureWorld, mrType: MrType): { author: string; reviewers: string[] } => {
  const other = () => faker.helpers.arrayElement(world.collaborators);
  switch (mrType) {
    case 'Authored':
      return { author: world.username, reviewers: pickCollaborators(world, 3) };
    case 'Reviewed':
      return { author: other(), reviewers: [world.username, ...pickCollaborators(world, 2)] };
    case 'Assigned':
      return {
        author: faker.datatype.boolean({ probability: 0.8 }) ? world.username : other(),
        reviewers: pickCollaborators(world, 3),
      };
  }
};

const commitAuthors = (world: FixtureWorld, author: string, count: number): string[] => {
  const coContributors = pickCollaborators(world, 2).filter((username) => username !== author);
  return times(count, () =>
    faker.helpers.weightedArrayElement([
      { value: author, weight: 9 },
      ...coContributors.map((username) => ({ value: username, weight: 1 })),
    ]),
  );
};

const rawMergeRequest = (world: FixtureWorld, project: FixtureProject, ids: Ids, mrType: MrType): MergeRequest => {
  const mergedAt = activityTimestamp(world.year);
  const createdAt = earlierTimestamp(mergedAt, 14 * 24);
  const gid = ids.gid('MergeRequest');
  const iid = iidOf(gid);
  const { author, reviewers } = participants(world, mrType);
  const commenters = [author, ...reviewers, ...pickCollaborators(world, 2)];

  const fetched = {
    id: gid,
    iid,
    title: title(),
    webUrl: `${world.instanceUrl}/${project.fullPath}/-/merge_requests/${iid}`,
    createdAt,
    mergedAt,
    diffStats: world.capabilities.diffStats
      ? times(faker.number.int({ min: 1, max: 14 }), () => ({
          additions: faker.number.int({ min: 0, max: 240 }),
          deletions: faker.number.int({ min: 0, max: 180 }),
          path: filePath(),
        }))
      : [],
    project: {
      id: project.gid,
      name: project.name,
      fullPath: project.fullPath,
      visibility: 'public',
      group: { id: project.group.gid, fullPath: project.group.fullPath, visibility: 'public' },
    },
    author: { username: author },
    reviewers: withinBound(reviewers.map((username) => ({ username }))),
    notes: {
      nodes: times(faker.number.int({ min: 0, max: 18 }), () => ({
        internal: faker.datatype.boolean({ probability: 0.02 }),
        author: { username: faker.helpers.arrayElement(commenters), name: null },
      })),
    },
    commits: {
      nodes: commitAuthors(world, author, faker.number.int({ min: 1, max: 22 })).map((username) => ({
        author: { username },
      })),
    },
    pipelines: {
      nodes: times(faker.number.int({ min: 0, max: 6 }), () => {
        const status = pickPipelineStatus();
        const totalJobs = faker.number.int({ min: 1, max: 40 });
        return {
          duration: faker.number.int({ min: 60, max: 2400 }),
          status,
          totalJobs,
          failedJobsCount: status === 'FAILED' ? faker.number.int({ min: 1, max: Math.min(totalJobs, 5) }) : 0,
        };
      }),
    },
  } satisfies Omit<MergeRequest, 'commitCount'>;

  return { ...fetched, commitCount: fetched.commits.nodes.length };
};

const buildMergeRequests = async (
  world: FixtureWorld,
  ids: Ids,
  mrType: MrType,
  count: number,
): Promise<MergeRequests> => {
  const raw = times(count, (): MergeRequest => {
    const mr = rawMergeRequest(world, pickProject(world), ids, mrType);
    const milestone = pickMilestone();
    const project = { ...mr.project, visibility: visibilityOf(world) };
    const labels = titled(pickLabels());

    return { ...mr, project, labels, milestone: milestone === null ? undefined : { title: milestone } };
  });
  const { publicBucket, privateBucket } = await bucket(raw, MERGE_REQUESTS, EVERYTHING_PUBLIC);

  return { publicMergeRequests: publicBucket, privateMergeRequests: privateBucket };
};

const approvedOnOpening = ({ publicMergeRequests, privateMergeRequests }: MergeRequests): ReviewedMergeRequests => ({
  publicMergeRequests: publicMergeRequests.map((mr) => ({ ...mr, approvedAt: mr.createdAt })),
  privateMergeRequests: privateMergeRequests.map((mr) => ({ ...mr, approvedAt: mr.createdAt })),
});

const notes = (world: FixtureWorld) => ({
  nodes: pickCollaborators(world, 5).flatMap((author) =>
    times(faker.number.int({ min: 1, max: 12 }), () => ({ internal: false, author: { username: author } })),
  ),
  pageInfo: { hasNextPage: false, endCursor: null },
});

const buildEpics = async (world: FixtureWorld, ids: Ids, count: number): Promise<Epics> => {
  const raw = times(count, (): UniqueEpic => {
    const group = pickProject(world).group;
    const gid = ids.gid('Epic');
    const iid = iidOf(gid);
    const createdAt = activityTimestamp(world.year);
    const closed = faker.datatype.boolean({ probability: 0.45 });
    const epicTypes = faker.helpers.arrayElements(['Authored', 'Assigned'] as const, { min: 1, max: 2 });
    const commented = notes(world);
    const closedAt = closed ? laterTimestamp(createdAt, 120 * 24) : null;
    const visibility = visibilityOf(world);

    return {
      epicTypes,
      id: gid,
      iid,
      createdAt,
      closedAt,
      state: closed ? 'closed' : 'opened',
      notes: commented,
      confidential: false,
      title: title(),
      webUrl: `${world.instanceUrl}/groups/${group.fullPath}/-/epics/${iid}`,
      group: { id: group.gid, fullPath: group.fullPath, visibility },
      author: {
        username: epicTypes.includes('Authored') ? world.username : faker.helpers.arrayElement(world.collaborators),
      },
      labels: titled(pickLabels()),
    };
  });
  const { publicBucket, privateBucket } = await bucket(raw, EPICS, EVERYTHING_PUBLIC);

  return { publicEpics: publicBucket, privateEpics: privateBucket };
};

const buildIssues = async (world: FixtureWorld, ids: Ids, epics: Epics, count: number): Promise<Issues> => {
  const epicIds = epics.publicEpics.map((epic) => epic.id);

  const raw = times(count, (): UniqueIssue => {
    const project = pickProject(world);
    const gid = ids.gid('Issue');
    const iid = iidOf(gid);
    const createdAt = activityTimestamp(world.year);
    const closed = faker.datatype.boolean({ probability: 0.62 });
    const epicId =
      epicIds.length > 0 && faker.datatype.boolean({ probability: 0.4 }) ? faker.helpers.arrayElement(epicIds) : null;
    const issueTypes = faker.helpers.arrayElements(['Authored', 'Assigned'] as const, { min: 1, max: 2 });
    const commented = notes(world);
    const milestone = pickMilestone();
    const closedAt = closed ? laterTimestamp(createdAt, 90 * 24) : null;
    const weight =
      world.capabilities.issueWeight && faker.datatype.boolean({ probability: 0.5 })
        ? faker.number.int({ min: 1, max: 8 })
        : null;
    const blocked = world.capabilities.issueBlocking && faker.datatype.boolean({ probability: 0.25 });
    const visibility = visibilityOf(world);

    return {
      issueTypes,
      id: gid,
      iid,
      projectId: String(project.numericId),
      createdAt,
      closedAt,
      weight,
      state: closed ? 'closed' : 'opened',
      confidential: false,
      epic: epicId === null ? undefined : { id: epicId },
      blockedByIssues: { nodes: blocked ? [{ id: gid }] : [] },
      notes: commented,
      milestone: milestone === null ? null : { title: milestone },
      title: title(),
      webUrl: `${world.instanceUrl}/${project.fullPath}/-/issues/${iid}`,
      project: {
        id: project.gid,
        name: project.name,
        fullPath: project.fullPath,
        visibility,
        group: { id: project.group.gid, fullPath: project.group.fullPath, visibility: 'public' },
      },
      author: {
        username: issueTypes.includes('Authored') ? world.username : faker.helpers.arrayElement(world.collaborators),
      },
      assignees: named(
        issueTypes.includes('Assigned')
          ? [world.username, ...pickCollaborators(world, 2)]
          : pickCollaborators(world, 3),
      ),
      labels: titled(pickLabels()),
    };
  });
  const { publicBucket, privateBucket } = await bucket(raw, ISSUES, EVERYTHING_PUBLIC);

  return { publicIssues: publicBucket, privateIssues: privateBucket };
};

const buildContributions = (
  world: FixtureWorld,
  issues: Issues,
  authored: MergeRequests,
  reviewed: MergeRequests,
): Contributions => {
  const at = (action: ContributionAction, createdAt?: string | null) =>
    createdAt?.startsWith(`${world.year}-`) ? [{ action, createdAt }] : [];
  const rows = [
    ...[...authored.publicMergeRequests, ...authored.privateMergeRequests].flatMap(({ createdAt, mergedAt }) => [
      ...at('mergeRequestOpened', createdAt),
      ...at('mergeRequestMerged', mergedAt),
    ]),
    ...[...reviewed.publicMergeRequests, ...reviewed.privateMergeRequests].flatMap(({ createdAt }) =>
      at('approved', laterTimestamp(createdAt, 48)),
    ),
    ...[...issues.publicIssues, ...issues.privateIssues].flatMap(({ createdAt, closedAt }) => [
      ...at('issueOpened', createdAt),
      ...at('issueClosed', closedAt),
    ]),
    ...times(VOLUMES.comments, () => at('commented', activityTimestamp(world.year))).flat(),
    ...times(VOLUMES.pushes, () => at('pushed', activityTimestamp(world.year))).flat(),
  ];
  const kept = rows.map(() => visibilityOf(world) === 'public');

  return {
    publicContributions: rows.filter((_, row) => kept[row]),
    privateContributions: rows.filter((_, row) => !kept[row]),
  };
};

const ACHIEVEMENTS = [
  ['Level 2 Contributor', 'Reached level 2 in the GitLab contributor programme', 1],
  ['Level 3 Contributor', 'Reached level 3 in the GitLab contributor programme', 1],
  ['100 Reviews!', 'Reviewed a hundred merge requests', 3],
  ['Merger', null, 1],
] as const;

const buildAwards = (world: FixtureWorld): Awards => {
  if (!world.capabilities.achievements) return { publicAwards: [], privateAwards: [] };

  const publicAwards = ACHIEVEMENTS.flatMap(([name, description, count], at) =>
    times(count, () => ({
      createdAt: activityTimestamp(world.year),
      showOnProfile: true as const,
      name,
      description,
      avatarUrl: `${world.instanceUrl}/uploads/-/system/achievements/achievement/avatar/${at + 1}/award.png`,
      groupFullPath: 'gitlab-org/achievements',
    })),
  );
  const privateAwards = world.capabilities.privateWork
    ? times(2, () => ({ createdAt: activityTimestamp(world.year) }))
    : [];

  return { publicAwards, privateAwards };
};

const userGid = (username: string): string => {
  let id = 0;
  for (const character of username) id = (id * 31 + (character.codePointAt(0) ?? 0)) % 1_000_003;

  return `gid://gitlab/User/${id}`;
};

const buildUserInfo = (world: FixtureWorld): z.infer<typeof userInfoSchema> => ({
  id: userGid(world.username),
  username: world.username,
  name: faker.person.fullName(),
  avatarUrl: `${world.instanceUrl}/uploads/-/system/user/avatar/1/avatar.png`,
  webUrl: `${world.instanceUrl}/${world.username}`,
  joinedAt: `${world.year - 4}-04-17T09:12:00Z`,
  bio: faker.person.bio(),
});

export const buildFixtures = async (world: FixtureWorld): Promise<FixtureBundle> => {
  const ids = new Ids();
  const epics = await buildEpics(world, ids, world.capabilities.epics ? VOLUMES.epics : 0);
  const issues = await buildIssues(world, ids, epics, VOLUMES.issues);
  const authored = await buildMergeRequests(world, ids, 'Authored', VOLUMES.authoredMergeRequests);
  const reviewed = await buildMergeRequests(world, ids, 'Reviewed', VOLUMES.reviewedMergeRequests);
  const assigned = await buildMergeRequests(world, ids, 'Assigned', VOLUMES.assignedMergeRequests);
  const userInfo = buildUserInfo(world);

  return {
    run_capabilities: world.capabilities,
    user_info: userInfo,
    epics,
    issues,
    assigned_merge_requests: assigned,
    reviewed_merge_requests: approvedOnOpening(reviewed),
    authored_merge_requests: authored,
    contributions: buildContributions(world, issues, authored, reviewed),
    awards: buildAwards(world),
  };
};

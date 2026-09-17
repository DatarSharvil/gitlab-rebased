import { faker } from '@faker-js/faker';
import type { z } from 'zod';
import type { RunCapabilities } from '~/shared/capabilities';
import type {
  networkGraphEpicSchema,
  networkGraphInputSchema,
  networkGraphIssueSchema,
  networkGraphMRSchema,
} from '~/shared/networkGraphSchema';
import type { epicsSchema, publicEpicSchema } from '../epics/epics_etl';
import type { issuesSchema, publicIssueSchema } from '../issues/issue_etl';
import type { mergeRequestsSchema, publicMergeRequestSchema } from '../merge_request/merge_request_etl';
import type { MergeRequest } from '../merge_request/merge_request_fetch';
import { getMergeRequestStatistics } from '../merge_request/merge_request_statistics';
import { PRIVATE_MILESTONE } from '../publishability/redaction';
import { withinBound } from '../testing/connections';
import type { userDetailsOutputSchema } from '../user_info/user_details_etl';
import type { userInfoSchema } from '../user_info/user_etl';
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
type PublicMergeRequest = z.infer<typeof publicMergeRequestSchema>;
type Issues = z.infer<typeof issuesSchema>;
type PublicIssue = z.infer<typeof publicIssueSchema>;
type Epics = z.infer<typeof epicsSchema>;
type PublicEpic = z.infer<typeof publicEpicSchema>;
type NetworkGraph = z.infer<typeof networkGraphInputSchema>;
type MrType = 'Authored' | 'Reviewed' | 'Assigned';

export type FixtureBundle = {
  run_capabilities: RunCapabilities;
  user_info: z.infer<typeof userInfoSchema>;
  epics: Epics;
  issues: Issues;
  assigned_merge_requests: MergeRequests;
  reviewed_merge_requests: MergeRequests;
  authored_merge_requests: MergeRequests;
  network_graph: NetworkGraph;
  user_details: z.infer<typeof userDetailsOutputSchema>;
};

const VOLUMES = {
  authoredMergeRequests: 138,
  reviewedMergeRequests: 94,
  assignedMergeRequests: 47,
  issues: 176,
  epics: 19,
  networkNeighbours: 64,
} as const;

const PRIVATE_SHARE = 0.3;

// Still one draw when the share is nil, so a world without private work leaves every other value alone.
const isRedacted = (world: FixtureWorld): boolean =>
  faker.datatype.boolean({ probability: world.capabilities.privateWork ? PRIVATE_SHARE : 0 });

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

// Each file is one query, so the bucket already asserts the user's relationship to every record in it: sampling
// author and reviewers independently produces records that query could not have returned.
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

// All three queries filter on `mergedAfter`/`mergedBefore`, so the merge date is the one field guaranteed to fall
// inside the year. Anchoring there and working back is what puts a December-of-the-previous-year opening in the data.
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
    // A run that cannot read diff statistics never asked for them, so every merge request in the
    // corpus arrives with the empty diff the ETL substitutes.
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

  // Read off the draw rather than drawn again, so the count and the walk beside it agree as in production.
  return { ...fetched, commitCount: fetched.commits.nodes.length };
};

const buildMergeRequests = (world: FixtureWorld, ids: Ids, mrType: MrType, count: number): MergeRequests => {
  const publicMergeRequests: PublicMergeRequest[] = [];
  const privateMergeRequests: MergeRequests['privateMergeRequests'] = [];

  for (let index = 0; index < count; index++) {
    const project = pickProject(world);
    const mr = rawMergeRequest(world, project, ids, mrType);
    const statistics = getMergeRequestStatistics(mr);
    const milestone = pickMilestone();
    const shared = { mrId: mr.id, projectId: project.gid, createdAt: mr.createdAt, mergedAt: mr.mergedAt };

    if (isRedacted(world)) {
      privateMergeRequests.push({
        ...shared,
        ...statistics.aggregate,
        private: true,
        milestone: milestone ? PRIVATE_MILESTONE : null,
      });
      continue;
    }

    publicMergeRequests.push({
      ...shared,
      ...statistics.aggregate,
      ...statistics.itemised,
      private: false,
      projectVisibility: 'public',
      iid: mr.iid,
      mrType,
      title: mr.title,
      webUrl: mr.webUrl,
      projectName: project.name,
      projectFullPath: project.fullPath,
      projectGroupFullPath: project.group.fullPath,
      diffStats: mr.diffStats,
      authorUsername: mr.author.username,
      reviewerUsernames: mr.reviewers.nodes.map((reviewer) => reviewer.username),
      labels: pickLabels(),
      milestone,
    });
  }

  return { publicMergeRequests, privateMergeRequests };
};

const comments = (world: FixtureWorld) => {
  const commentCounts = pickCollaborators(world, 5).map((author) => ({
    author,
    numberOfComments: faker.number.int({ min: 1, max: 12 }),
  }));

  return {
    commentCounts,
    commentCount: commentCounts.reduce((total, entry) => total + entry.numberOfComments, 0),
  };
};

const buildEpics = (world: FixtureWorld, ids: Ids, count: number): Epics => {
  const publicEpics: PublicEpic[] = [];
  const privateEpics: Epics['privateEpics'] = [];

  for (let index = 0; index < count; index++) {
    const group = pickProject(world).group;
    const gid = ids.gid('Epic');
    const iid = iidOf(gid);
    const createdAt = activityTimestamp(world.year);
    const closed = faker.datatype.boolean({ probability: 0.45 });
    const epicTypes = faker.helpers.arrayElements(['Authored', 'Assigned'] as const, { min: 1, max: 2 });
    const { commentCounts, commentCount } = comments(world);
    const shared = {
      epicTypes,
      id: gid,
      groupId: group.gid,
      createdAt,
      closedAt: closed ? laterTimestamp(createdAt, 120 * 24) : null,
      state: closed ? 'closed' : 'opened',
      commentCount,
    };

    if (isRedacted(world)) {
      privateEpics.push({ ...shared, private: true });
      continue;
    }

    publicEpics.push({
      ...shared,
      commentCounts,
      private: false,
      confidential: false,
      ancestors: [],
      title: title(),
      webUrl: `${world.instanceUrl}/groups/${group.fullPath}/-/epics/${iid}`,
      groupFullPath: group.fullPath,
      authorUsername: epicTypes.includes('Authored') ? world.username : faker.helpers.arrayElement(world.collaborators),
      participantUsernames: [world.username, ...pickCollaborators(world, 5)],
      labels: pickLabels(),
    });
  }

  return { publicEpics, privateEpics };
};

const buildIssues = (world: FixtureWorld, ids: Ids, epics: Epics, count: number): Issues => {
  const publicIssues: PublicIssue[] = [];
  const privateIssues: Issues['privateIssues'] = [];
  const epicIds = epics.publicEpics.map((epic) => epic.id);

  for (let index = 0; index < count; index++) {
    const project = pickProject(world);
    const gid = ids.gid('Issue');
    const iid = iidOf(gid);
    const createdAt = activityTimestamp(world.year);
    const closed = faker.datatype.boolean({ probability: 0.62 });
    const epicId =
      epicIds.length > 0 && faker.datatype.boolean({ probability: 0.4 }) ? faker.helpers.arrayElement(epicIds) : null;
    const issueTypes = faker.helpers.arrayElements(['Authored', 'Assigned'] as const, { min: 1, max: 2 });
    const { commentCounts, commentCount } = comments(world);
    const milestone = pickMilestone();
    const shared = {
      issueTypes,
      projectId: project.gid,
      createdAt,
      closedAt: closed ? laterTimestamp(createdAt, 90 * 24) : null,
      weight:
        world.capabilities.issueWeight && faker.datatype.boolean({ probability: 0.5 })
          ? faker.number.int({ min: 1, max: 8 })
          : null,
      state: closed ? 'closed' : 'opened',
      hasBlockingIssues: world.capabilities.issueBlocking && faker.datatype.boolean({ probability: 0.25 }),
      hasEpic: epicId !== null,
      commentCount,
    };

    if (isRedacted(world)) {
      privateIssues.push({
        ...shared,
        private: true,
        issueId: gid,
        milestone: milestone ? PRIVATE_MILESTONE : null,
      });
      continue;
    }

    publicIssues.push({
      ...shared,
      commentCounts,
      milestone,
      private: false,
      confidential: false,
      iid,
      id: gid,
      title: title(),
      webUrl: `${world.instanceUrl}/${project.fullPath}/-/issues/${iid}`,
      projectName: project.name,
      projectFullPath: project.fullPath,
      projectGroupFullPath: project.group.fullPath,
      authorUsername: issueTypes.includes('Authored')
        ? world.username
        : faker.helpers.arrayElement(world.collaborators),
      assigneeUsernames: issueTypes.includes('Assigned')
        ? [world.username, ...pickCollaborators(world, 2)]
        : pickCollaborators(world, 3),
      labels: pickLabels(),
      epicId,
    });
  }

  return { publicIssues, privateIssues };
};

const buildNetworkGraph = (
  world: FixtureWorld,
  ids: Ids,
  epics: Epics,
  issues: Issues,
  mergeRequests: MergeRequests[],
): NetworkGraph => {
  const graphEpics: z.infer<typeof networkGraphEpicSchema>[] = [
    ...epics.publicEpics.map((epic) => ({
      isPrivate: false as const,
      isDirectlyRelatedToUser: true,
      id: epic.id,
      epicType: epic.epicTypes,
      confidential: epic.confidential,
      title: epic.title,
      webUrl: epic.webUrl,
    })),
    ...epics.privateEpics.map((epic) => ({
      isPrivate: true as const,
      isDirectlyRelatedToUser: true,
      id: epic.id,
      epicType: ['NA' as const],
    })),
  ];

  const graphIssues: z.infer<typeof networkGraphIssueSchema>[] = [
    ...issues.publicIssues.map((issue) => ({
      isPrivate: false as const,
      isDirectlyRelatedToUser: true,
      id: issue.id,
      projectGid: issue.projectId,
      issueType: issue.issueTypes,
      epicId: issue.epicId ?? undefined,
      linkedIssueIds: [],
      confidential: issue.confidential,
      title: issue.title,
      webUrl: issue.webUrl,
      projectFullPath: issue.projectFullPath,
    })),
    ...issues.privateIssues.map((issue) => ({
      isPrivate: true as const,
      isDirectlyRelatedToUser: true,
      id: issue.issueId,
      projectGid: issue.projectId,
      issueType: issue.issueTypes,
    })),
  ];

  const issueIds = graphIssues.map((issue) => issue.id);

  const graphMergeRequests: z.infer<typeof networkGraphMRSchema>[] = mergeRequests.flatMap((set) => [
    ...set.publicMergeRequests.map((mr) => ({
      isPrivate: false as const,
      isDirectlyRelatedToUser: true,
      id: mr.mrId,
      issueIds: faker.helpers.arrayElements(issueIds, { min: 0, max: 3 }),
      projectGid: mr.projectId,
      mrType: [mr.mrType],
      projectVisibility: mr.projectVisibility,
      title: mr.title,
      webUrl: mr.webUrl,
      projectFullPath: mr.projectFullPath,
    })),
    // A private merge request reaches the graph only through a linked issue, and that path types it `Unrelated`.
    ...set.privateMergeRequests.map((mr) => ({
      isPrivate: true as const,
      isDirectlyRelatedToUser: true,
      id: mr.mrId,
      issueIds: faker.helpers.arrayElements(issueIds, { min: 0, max: 2 }),
      projectGid: mr.projectId,
      mrType: ['Unrelated' as const],
    })),
  ]);

  // Second-degree neighbours: without them the graph is a star and the filters have nothing to filter.
  for (let index = 0; index < VOLUMES.networkNeighbours; index++) {
    const project = pickProject(world);
    const gid = ids.gid('MergeRequest');
    const iid = iidOf(gid);
    graphMergeRequests.push({
      isPrivate: false,
      isDirectlyRelatedToUser: false,
      id: gid,
      issueIds: faker.helpers.arrayElements(issueIds, { min: 1, max: 2 }),
      projectGid: project.gid,
      mrType: ['Unrelated'],
      projectVisibility: 'public',
      title: title(),
      webUrl: `${world.instanceUrl}/${project.fullPath}/-/merge_requests/${iid}`,
      projectFullPath: project.fullPath,
    });
  }

  // The API reports a relates_to link from both ends, so a public pair is symmetric; a link to a private issue
  // survives on the public side alone, which the graph must still draw.
  const publicGraphIssues = graphIssues.filter((issue) => !issue.isPrivate);
  const linkedIssueIdsById = new Map<string, Set<string>>(publicGraphIssues.map((issue) => [issue.id, new Set()]));
  const privateIssueIds = graphIssues.filter((issue) => issue.isPrivate).map((issue) => issue.id);

  for (const issue of publicGraphIssues) {
    for (const other of faker.helpers.arrayElements(
      publicGraphIssues.filter((candidate) => candidate.id !== issue.id),
      faker.number.int({ min: 0, max: 2 }),
    )) {
      linkedIssueIdsById.get(issue.id)?.add(other.id);
      linkedIssueIdsById.get(other.id)?.add(issue.id);
    }
    for (const privateId of faker.helpers.arrayElements(privateIssueIds, faker.number.int({ min: 0, max: 1 }))) {
      linkedIssueIdsById.get(issue.id)?.add(privateId);
    }
  }

  for (const issue of publicGraphIssues) {
    issue.linkedIssueIds = Array.from(linkedIssueIdsById.get(issue.id) ?? []).sort();
  }

  return { epics: graphEpics, issues: graphIssues, mergeRequests: graphMergeRequests };
};

/**
 * A subject's id follows their username rather than the counter every other id follows: two
 * fixture worlds are two people, and a store keyed on `user_info.id` holds the second in place of
 * the first when they share one.
 */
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

const buildUserDetails = (world: FixtureWorld): z.infer<typeof userDetailsOutputSchema> => {
  // Every other list is drawn out of these: this file holds only what a person and the subject both starred.
  const starred = faker.helpers.arrayElements(world.projects, { min: 4, max: 9 });

  return {
    users: [world.username, ...world.collaborators].map((username) => ({
      username,
      bio: faker.datatype.boolean({ probability: 0.6 }) ? faker.person.bio() : null,
      avatarUrl: faker.datatype.boolean({ probability: 0.2 })
        ? null
        : `${world.instanceUrl}/uploads/-/system/user/avatar/${faker.number.int({ min: 2, max: 9999 })}/avatar.png`,
      createdAt: `${world.year - faker.number.int({ min: 1, max: 9 })}-06-02T11:04:00Z`,
      groupCount: faker.number.int({ min: 0, max: 12 }),
      jobTitle: faker.datatype.boolean({ probability: 0.7 }) ? faker.person.jobTitle() : null,
      organization: faker.datatype.boolean({ probability: 0.5 }) ? faker.company.name() : null,
      starredProjects: (username === world.username ? starred : faker.helpers.arrayElements(starred)).map(
        (project) => ({
          name: project.name,
          fullPath: project.fullPath,
        }),
      ),
    })),
  };
};

export const buildFixtures = (world: FixtureWorld): FixtureBundle => {
  const ids = new Ids();
  const epics = buildEpics(world, ids, world.capabilities.epics ? VOLUMES.epics : 0);
  const issues = buildIssues(world, ids, epics, VOLUMES.issues);
  const authored = buildMergeRequests(world, ids, 'Authored', VOLUMES.authoredMergeRequests);
  const reviewed = buildMergeRequests(world, ids, 'Reviewed', VOLUMES.reviewedMergeRequests);
  const assigned = buildMergeRequests(world, ids, 'Assigned', VOLUMES.assignedMergeRequests);

  return {
    // Every gated field is built from this same record, so a bundle claiming no epics cannot also carry them.
    run_capabilities: world.capabilities,
    user_info: buildUserInfo(world),
    epics,
    issues,
    assigned_merge_requests: assigned,
    reviewed_merge_requests: reviewed,
    authored_merge_requests: authored,
    network_graph: buildNetworkGraph(world, ids, epics, issues, [authored, reviewed, assigned]),
    user_details: buildUserDetails(world),
  };
};

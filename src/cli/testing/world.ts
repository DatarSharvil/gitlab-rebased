import { EVERY_CAPABILITY, type RunCapabilities } from '~/shared/capabilities';
import { rng } from '~/shared/seededRandom';
import type { GitLabEvent } from '../contributions/contribution_fetch';
import type { ProjectFeatureAccessLevel } from '../projects/project_info_fetch';
import { dealt, drawnFrom, type Measured, pick, shuffled, weighted } from './measured';

type Visibility = 'public' | 'private';

export interface WorldGroup {
  readonly id: number;
  readonly gid: string;
  readonly fullPath: string;
  readonly visibility: Visibility;
  readonly shareWithGroupLock?: boolean;
}

export interface WorldProject {
  readonly id: number;
  readonly gid: string;
  readonly fullPath: string;
  readonly name: string;
  readonly visibility: Visibility;
  readonly group: WorldGroup;
  readonly features?: Partial<Record<'issues' | 'merge_requests' | 'repository', ProjectFeatureAccessLevel>>;
}

interface WorldPipeline {
  /** Null for a pipeline that has not finished. */
  readonly duration: number | null;
  readonly status: string;
  readonly totalJobs: number;
  readonly failedJobsCount: number;
}

type MergeRequestVariant = 'Authored' | 'Reviewed' | 'Assigned';

export interface WorldMergeRequest {
  readonly gid: string;
  readonly iid: string;
  readonly variant: MergeRequestVariant;
  readonly project: WorldProject;
  readonly title: string;
  readonly createdAt: string;
  readonly mergedAt: string;
  readonly author: string;
  readonly reviewers: readonly string[];
  readonly diffStats: readonly { readonly additions: number; readonly deletions: number; readonly path: string }[];
  readonly labels: readonly string[];
  readonly milestone: string | null;
  readonly noteAuthors: readonly string[];
  readonly commitAuthors: readonly string[];
  readonly pipelines: readonly WorldPipeline[];
  readonly sourceProjectDeleted?: true;
}

type IssueVariant = 'Authored' | 'Assigned';

export interface WorldIssue {
  readonly gid: string;
  readonly iid: string;
  readonly variant: IssueVariant;
  readonly project: WorldProject;
  readonly title: string;
  readonly createdAt: string;
  readonly closedAt: string | null;
  readonly state: 'opened' | 'closed';
  readonly confidential: boolean;
  readonly author: string;
  readonly weight: number | null;
  readonly labels: readonly string[];
  readonly milestone: string | null;
  readonly noteAuthors: readonly string[];
  readonly epic: WorldEpic | undefined;
}

export interface WorldEpic {
  readonly gid: string;
  readonly iid: string;
  readonly variant: 'Authored' | 'Assigned';
  readonly group: WorldGroup;
  readonly title: string;
  readonly createdAt: string;
  readonly author: string;
  readonly noteAuthors: readonly string[];
}

export interface WorldAchievement {
  readonly name: string;
  readonly description: string | null;
  readonly avatarUrl: string | null;
  readonly group: WorldGroup | null;
}

export interface WorldAward {
  readonly createdAt: string;
  readonly showOnProfile: boolean;
  readonly achievement: WorldAchievement;
}

export type WorldEvent = Omit<GitLabEvent, 'id' | 'project_id'> & { readonly project: WorldProject | null };

export interface World {
  readonly instanceUrl: string;
  readonly username: string;
  readonly subjectId: string;
  readonly year: number;
  readonly capabilities: RunCapabilities;
  readonly memberships: readonly WorldGroup[];
  readonly groups: readonly WorldGroup[];
  readonly projects: readonly WorldProject[];
  readonly mergeRequests: readonly WorldMergeRequest[];
  readonly issues: readonly WorldIssue[];
  readonly epics: readonly WorldEpic[];
  readonly events: readonly WorldEvent[];
  readonly awards: readonly WorldAward[];
  readonly openGroup: WorldGroup;
  readonly openProject: WorldProject;
  readonly closedGroup: WorldGroup;
  readonly lockedGroup: WorldGroup;
  readonly closedProject: WorldProject;
  readonly openMergeRequest: WorldMergeRequest;
  readonly closedMergeRequest: WorldMergeRequest;
  readonly openIssue: WorldIssue;
  readonly closedIssue: WorldIssue;
  readonly epic: WorldEpic;
}

export interface WorldSubject {
  readonly instanceUrl: string;
  readonly username: string;
  readonly year: number;
  readonly seed: number;
  readonly capabilities: RunCapabilities;
}

interface WorldVolumes {
  readonly groups: number;
  readonly groupMemberships: number;
  readonly projects: number;
  readonly mergeRequestProjects: number;
  readonly authoredMergeRequests: number;
  readonly reviewedMergeRequests: number;
  readonly assignedMergeRequests: number;
  readonly authoredAndAssignedMergeRequests: number;
  readonly authoredAndReviewedMergeRequests: number;
  readonly issueProjects: number;
  readonly authoredIssues: number;
  readonly assignedIssues: number;
  readonly epics: number;
  readonly collaborators: number;
  readonly awardsPerAchievement: readonly number[];
}

/** Over 144 merge requests, mean 4.81. */
const NOTES_PER_MERGE_REQUEST: Measured = [0, 1, 1, 1, 4, 12, 19, 47, 99];
/** Over 144 merge requests, mean 1.72. */
const COMMITS_PER_MERGE_REQUEST: Measured = [0, 1, 1, 1, 1, 3, 5, 20, 21];
/** Over 144 merge requests, mean 3.65. */
const PIPELINES_PER_MERGE_REQUEST: Measured = [0, 1, 2, 3, 4, 5, 7, 35, 40];
/** Over 518 pipelines, in seconds, mean 457. */
const PIPELINE_SECONDS: Measured = [0, 13, 195, 276, 301, 428, 1609, 5677, 11153];
/** Over 519 pipelines, mean 19.60. The pipeline reports this itself; nothing walks its jobs. */
const JOBS_PER_PIPELINE: Measured = [1, 1, 9, 10, 12, 12, 12, 75, 362];
/** Over the 108 pipelines that failed one, mean 1.94. A pipeline that did not fail fails no job. */
const FAILED_JOBS_PER_FAILED_PIPELINE: Measured = [1, 1, 1, 1, 1, 2, 3, 4, 5];
/** Over 186 merge requests, mean 2.72. */
const DIFF_STAT_FILES_PER_MERGE_REQUEST: Measured = [0, 1, 1, 2, 2, 6, 7, 15, 29];
/** Over 186 merge requests, mean 1.60. */
const REVIEWERS_PER_MERGE_REQUEST: Measured = [0, 1, 1, 1, 2, 3, 3, 5, 5];
/** Over 186 merge requests, in hours, mean 41.9. */
const HOURS_OPEN: Measured = [0.1, 0.4, 1.1, 7.5, 25.9, 80.3, 227, 373.3, 1179.1];
/** Over 45 issues, mean 4.29. */
const NOTES_PER_ISSUE: Measured = [0, 0, 1, 3, 6, 10, 17, 25, 25];
/** Over 506 changed files, mean 14.99 added and 8.00 deleted. */
const ADDITIONS_PER_FILE: Measured = [0, 1, 1, 4, 12, 41, 75, 153, 437];
const DELETIONS_PER_FILE: Measured = [0, 0, 0, 1, 4, 11, 29, 144, 309];
/** Over 47 issues, mean 3.45; and over the 145 merge requests the label query answered for, 3.16. */
const LABELS_PER_ISSUE: Measured = [0, 1, 1, 3, 5, 7, 8, 9, 9];
const LABELS_PER_MERGE_REQUEST: Measured = [0, 0, 1, 4, 4, 4, 5, 12, 13];
/** 7 of the 12 awards on one gitlab.com profile were dated in the year of the recording. */
const AWARD_IS_OF_THE_YEAR = 7 / 12;

/** 186 merge requests over 10 projects: a merge request's own project is a cache hit after the first few. */
const MERGE_REQUESTS_PER_PROJECT = [140, 14, 7, 6, 5, 4, 4, 3, 2, 1];

/** 216 of the 249 projects looked up were public, 31 private and 2 internal — the last two alike here. */
const PROJECT_IS_PUBLIC = 216 / 249;
/** 4 of the 132 groups looked up were private. */
const GROUPS_PER_PRIVATE_GROUP = 132 / 4;
/** 34 of the subject's 47 issues were closed, and 12 of them confidential. */
const ISSUE_IS_CLOSED = 34 / 47;
const ISSUE_IS_CONFIDENTIAL = 12 / 47;
/** 2 of the 47 carried a milestone, and 1 a weight — that one weighed 140, which is the sample. */
const ISSUE_HAS_MILESTONE = 2 / 47;
const ISSUE_HAS_WEIGHT = 1 / 47;
const ISSUE_WEIGHT = 140;
/** 6 of the 145 merge requests the label query answered for carried a milestone. */
const MERGE_REQUEST_HAS_MILESTONE = 6 / 145;
/** 518 of 525 pipelines reported a duration; the rest had not finished. */
const PIPELINE_REPORTS_DURATION = 518 / 525;

// The recording predates `status`, so GitLab's precedence over a pipeline's jobs is folded onto the 519 that held one.
const PIPELINE_STATUSES: readonly (readonly [string, number])[] = [
  ['SUCCESS', 406],
  ['FAILED', 108],
  ['CANCELED', 5],
];

const GROUP_NAMES = ['acme-platform', 'acme-frontend', 'acme-infra', 'open-tooling'];
const PROJECT_NAMES = ['api-gateway', 'web-client', 'design-system', 'runner-images', 'docs-site', 'auth-service'];
const GIVEN_NAMES = ['ada', 'bo', 'cleo', 'dara', 'esme', 'finn', 'gita', 'hugo'];
const FAMILY_NAMES = ['okoro', 'petrov', 'quinn', 'rios', 'sato', 'tran', 'ulloa', 'vance'];
const LABELS = [
  'backend',
  'frontend',
  'bug',
  'feature',
  'documentation',
  'security',
  'tech debt',
  'ux',
  'performance',
  'flaky test',
  'database',
  'ci',
  'dependency',
];
const MILESTONES = ['17.8', '17.9', '18.0'];
const SOURCE_PATHS = [
  'src/cli/client.ts',
  'src/web/pages/index.astro',
  'doc/CLI.md',
  'spec/fixtures/api.v2/one.yml',
  'Gemfile',
];

const GENERATED_GROUP = 2000;
const GENERATED_PROJECT = 3000;
const GENERATED_MERGE_REQUEST = 10_000;
const GENERATED_ISSUE = 50_000;
const GENERATED_EPIC = 90_000;
const GENERATED_ACHIEVEMENT = 70_000;

const ACHIEVEMENT_NAMES = [
  '100 Reviews!',
  'Maintainer',
  'Fast review!',
  'Approver',
  'Merger',
  'Fixer-upper',
  'Team Member',
];

const TEST_SUBJECT: WorldSubject = {
  instanceUrl: 'https://gitlab.example.com',
  username: 'test-user',
  year: 2026,
  seed: 20261201,
  capabilities: EVERY_CAPABILITY,
};

const userIdOf = (username: string): string => {
  let id = 0;
  for (const character of username) id = (id * 31 + (character.codePointAt(0) ?? 0)) % 1_000_003;
  return `gid://gitlab/User/${id}`;
};

const times = <T>(count: number, build: (index: number) => T): T[] =>
  Array.from({ length: Math.max(0, Math.round(count)) }, (_, index) => build(index));

const during = (year: number, draw: number): string => {
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1) - 1;
  return new Date(Math.floor((start + draw * (end - start)) / 60_000) * 60_000).toISOString();
};

const before = (timestamp: string, hours: number): string =>
  new Date(Math.floor((new Date(timestamp).getTime() - hours * 3_600_000) / 60_000) * 60_000).toISOString();

const idOf = ({ gid }: { readonly gid: string }): number => Number(gid.split('/').pop());

type Tracked = { readonly project: WorldProject; readonly gid: string };

/** The recording measured no events, so these are dated off the records the subject took part in. */
const eventsIn = (
  username: string,
  mergeRequests: readonly WorldMergeRequest[],
  issues: readonly WorldIssue[],
): WorldEvent[] => {
  const on = (record: Tracked, target_type: string, action_name: string, created_at: string): WorldEvent => ({
    project: record.project,
    action_name,
    target_type,
    target_id: idOf(record),
    created_at,
  });
  const commented = (record: Tracked, noteable_type: string, created_at: string): WorldEvent => ({
    ...on(record, 'Note', 'commented on', created_at),
    note: { noteable_type, noteable_id: idOf(record), confidential: false, internal: false },
  });
  const own = (authors: readonly string[]) => authors.filter((author) => author === username);
  const unique = [...new Map(mergeRequests.map((mergeRequest) => [mergeRequest.gid, mergeRequest])).values()];

  return [
    ...unique.flatMap((mr) => [
      ...(mr.author === username
        ? [on(mr, 'MergeRequest', 'opened', mr.createdAt), on(mr, 'MergeRequest', 'accepted', mr.mergedAt)]
        : []),
      ...(mergeRequests.some(({ gid, variant }) => gid === mr.gid && variant === 'Reviewed')
        ? [on(mr, 'MergeRequest', 'approved', before(mr.mergedAt, 1))]
        : []),
      ...own(mr.noteAuthors).map(() => commented(mr, 'MergeRequest', before(mr.mergedAt, 2))),
      ...own(mr.commitAuthors).map(
        (): WorldEvent => ({
          project: mr.project,
          action_name: 'pushed to',
          target_type: null,
          target_id: null,
          created_at: before(mr.mergedAt, 3),
        }),
      ),
    ]),
    ...issues.flatMap((issue) => [
      ...(issue.author === username ? [on(issue, 'Issue', 'opened', issue.createdAt)] : []),
      ...(issue.closedAt === null ? [] : [on(issue, 'Issue', 'closed', issue.closedAt)]),
      ...own(issue.noteAuthors).map(() => commented(issue, 'Issue', before(issue.createdAt, -1))),
    ]),
  ].sort((one, other) => (one.created_at < other.created_at ? 1 : -1));
};

const buildWorld = (volumes: WorldVolumes, subject: WorldSubject = TEST_SUBJECT): World => {
  const { instanceUrl, username, year, capabilities } = subject;
  const draw = rng(subject.seed);

  const openGroup: WorldGroup = { id: 2, gid: 'gid://gitlab/Group/2', fullPath: 'open-group', visibility: 'public' };
  const closedGroup: WorldGroup = {
    id: 4,
    gid: 'gid://gitlab/Group/4',
    fullPath: 'closed-group',
    visibility: 'private',
  };
  const awardingGroup: WorldGroup = {
    id: 6,
    gid: 'gid://gitlab/Group/6',
    fullPath: 'awarding-group',
    visibility: 'public',
  };
  const closedAwardingGroup: WorldGroup = {
    id: 7,
    gid: 'gid://gitlab/Group/7',
    fullPath: 'closed-awarding-group',
    visibility: 'private',
  };
  const lockedGroup: WorldGroup = {
    id: 8,
    gid: 'gid://gitlab/Group/8',
    fullPath: 'locked-group',
    visibility: 'public',
    shareWithGroupLock: true,
  };
  const openProject: WorldProject = {
    id: 1,
    gid: 'gid://gitlab/Project/1',
    fullPath: 'open-group/open-project',
    name: 'Open Project',
    visibility: 'public',
    group: openGroup,
  };
  const closedProject: WorldProject = {
    id: 3,
    gid: 'gid://gitlab/Project/3',
    fullPath: 'closed-group/internal-project',
    name: 'Internal Project',
    visibility: 'public',
    group: closedGroup,
  };

  const groups: WorldGroup[] = [
    openGroup,
    closedGroup,
    ...times(volumes.groups - 2, (index) => {
      const id = GENERATED_GROUP + index;
      return {
        id,
        gid: `gid://gitlab/Group/${id}`,
        fullPath: `${GROUP_NAMES[index % GROUP_NAMES.length]}-${index}`,
        visibility: index % GROUPS_PER_PRIVATE_GROUP === 0 ? ('private' as const) : ('public' as const),
      };
    }),
  ];
  const hostGroups = groups.length > 2 ? groups.slice(2) : [openGroup];

  const projects: WorldProject[] = [
    openProject,
    closedProject,
    ...times(volumes.projects - 2, (index) => {
      const id = GENERATED_PROJECT + index;
      const group = hostGroups[index % hostGroups.length];
      const name = `${PROJECT_NAMES[index % PROJECT_NAMES.length]}-${index}`;
      return {
        id,
        gid: `gid://gitlab/Project/${id}`,
        fullPath: `${group.fullPath}/${name}`,
        name,
        visibility: draw() < PROJECT_IS_PUBLIC ? ('public' as const) : ('private' as const),
        group,
      };
    }),
  ];

  const collaborators = times(volumes.collaborators, (index) => {
    const given = GIVEN_NAMES[index % GIVEN_NAMES.length];
    const family = FAMILY_NAMES[Math.floor(index / GIVEN_NAMES.length) % FAMILY_NAMES.length];
    return `${given}-${family}`;
  });

  const people = [username, ...collaborators];
  const someone = (): string => pick(people, draw());

  const labelsFrom = (measured: Measured, id: number): string[] =>
    times(drawnFrom(measured, draw()), (index) => LABELS[(id + index) % LABELS.length]);

  const issueAt = (
    id: number,
    variant: IssueVariant,
    project: WorldProject,
    kind: { confidential: number; notes: number },
  ): WorldIssue => {
    const opened = draw();
    const closed = draw() < ISSUE_IS_CLOSED;

    return {
      gid: `gid://gitlab/Issue/${id}`,
      iid: String(id),
      variant,
      project,
      title: `An ordinary issue title ${id}`,
      createdAt: during(year, opened),
      closedAt: closed ? during(year, opened + (1 - opened) * draw()) : null,
      state: closed ? 'closed' : 'opened',
      confidential: draw() < kind.confidential,
      author: variant === 'Authored' ? username : someone(),
      weight: draw() < ISSUE_HAS_WEIGHT ? ISSUE_WEIGHT : null,
      labels: labelsFrom(LABELS_PER_ISSUE, id),
      milestone: draw() < ISSUE_HAS_MILESTONE ? pick(MILESTONES, draw()) : null,
      noteAuthors: times(kind.notes, () => someone()),
      epic: undefined,
    };
  };

  const landmarkIssue = (id: number, iid: string, variant: IssueVariant, project: WorldProject): WorldIssue => ({
    gid: `gid://gitlab/Issue/${id}`,
    iid,
    variant,
    project,
    title: 'An ordinary issue title',
    createdAt: `${year}-03-01T00:00:00Z`,
    closedAt: null,
    state: 'opened',
    confidential: false,
    author: variant === 'Authored' ? username : 'someone-else',
    weight: null,
    labels: [],
    milestone: null,
    noteAuthors: [],
    epic: undefined,
  });

  const openIssue = landmarkIssue(500, '5', 'Authored', openProject);
  const closedIssue = landmarkIssue(600, '6', 'Assigned', closedProject);

  const issueProjects = projects.slice(0, Math.max(1, volumes.issueProjects));
  const ownIssues = times(volumes.authoredIssues + volumes.assignedIssues - 2, (index) =>
    issueAt(
      GENERATED_ISSUE + index,
      index < volumes.authoredIssues - 1 ? 'Authored' : 'Assigned',
      issueProjects[index % issueProjects.length],
      { confidential: ISSUE_IS_CONFIDENTIAL, notes: drawnFrom(NOTES_PER_ISSUE, draw()) },
    ),
  );

  const issues = [openIssue, closedIssue, ...ownIssues];

  const epics: WorldEpic[] = [
    {
      gid: 'gid://gitlab/Epic/900',
      iid: '9',
      variant: 'Authored',
      group: openGroup,
      title: 'An ordinary epic title',
      createdAt: `${year}-03-01T00:00:00Z`,
      author: username,
      noteAuthors: [],
    },
    ...times(volumes.epics - 1, (index): WorldEpic => {
      const id = GENERATED_EPIC + index;
      const createdAt = during(year, draw());
      const author = someone();
      return {
        gid: `gid://gitlab/Epic/${id}`,
        iid: String(id),
        variant: author === username ? 'Authored' : 'Assigned',
        group: hostGroups[index % hostGroups.length],
        title: `An ordinary epic title ${id}`,
        createdAt,
        author,
        noteAuthors: times(drawnFrom(NOTES_PER_ISSUE, draw()), () => someone()),
      };
    }),
  ];

  const openMergeRequest: WorldMergeRequest = {
    gid: 'gid://gitlab/MergeRequest/10',
    iid: '1',
    variant: 'Authored',
    project: openProject,
    title: 'An ordinary merge request title',
    createdAt: `${year}-03-01T00:00:00Z`,
    mergedAt: `${year}-03-02T00:00:00Z`,
    author: username,
    reviewers: [],
    diffStats: [{ additions: 4, deletions: 1, path: 'src/cli/client.ts' }],
    labels: [],
    milestone: null,
    noteAuthors: [],
    commitAuthors: [],
    pipelines: [],
  };
  const closedMergeRequest: WorldMergeRequest = {
    ...openMergeRequest,
    gid: 'gid://gitlab/MergeRequest/20',
    iid: '2',
    variant: 'Reviewed',
    project: closedProject,
  };

  const workedIn = projects.slice(0, Math.max(1, volumes.mergeRequestProjects));
  const variants: MergeRequestVariant[] = [
    ...times(volumes.authoredMergeRequests - 1, () => 'Authored' as const),
    ...times(volumes.reviewedMergeRequests - 1 - volumes.authoredAndReviewedMergeRequests, () => 'Reviewed' as const),
    ...times(volumes.assignedMergeRequests - volumes.authoredAndAssignedMergeRequests, () => 'Assigned' as const),
  ];
  const placements = shuffled(
    dealt(variants.length, MERGE_REQUESTS_PER_PROJECT.slice(0, workedIn.length)).flatMap((count, index) =>
      times(count, () => workedIn[index]),
    ),
    draw,
  );

  const mergeRequests: WorldMergeRequest[] = [
    openMergeRequest,
    closedMergeRequest,
    ...variants.map((variant, index) => {
      const id = GENERATED_MERGE_REQUEST + index;
      const mergedAt = during(year, draw());

      return {
        gid: `gid://gitlab/MergeRequest/${id}`,
        iid: String(id),
        variant,
        project: placements[index] ?? workedIn[0],
        title: `An ordinary merge request title ${id}`,
        createdAt: before(mergedAt, drawnFrom(HOURS_OPEN, draw())),
        mergedAt,
        author: variant === 'Authored' ? username : someone(),
        reviewers: times(drawnFrom(REVIEWERS_PER_MERGE_REQUEST, draw()), () => someone()),
        diffStats: times(drawnFrom(DIFF_STAT_FILES_PER_MERGE_REQUEST, draw()), (file) => ({
          additions: drawnFrom(ADDITIONS_PER_FILE, draw()),
          deletions: drawnFrom(DELETIONS_PER_FILE, draw()),
          path: SOURCE_PATHS[(id + file) % SOURCE_PATHS.length],
        })),
        labels: labelsFrom(LABELS_PER_MERGE_REQUEST, id),
        milestone: draw() < MERGE_REQUEST_HAS_MILESTONE ? pick(MILESTONES, draw()) : null,
        noteAuthors: times(drawnFrom(NOTES_PER_MERGE_REQUEST, draw()), () => someone()),
        commitAuthors: times(drawnFrom(COMMITS_PER_MERGE_REQUEST, draw()), () => someone()),
        pipelines: times(drawnFrom(PIPELINES_PER_MERGE_REQUEST, draw()), () => {
          const finished = draw() < PIPELINE_REPORTS_DURATION;
          const status = finished ? weighted(PIPELINE_STATUSES, draw()) : 'RUNNING';
          const totalJobs = drawnFrom(JOBS_PER_PIPELINE, draw());
          return {
            duration: finished ? drawnFrom(PIPELINE_SECONDS, draw()) : null,
            status,
            totalJobs,
            failedJobsCount:
              status === 'FAILED' ? Math.min(totalJobs, drawnFrom(FAILED_JOBS_PER_FAILED_PIPELINE, draw())) : 0,
          };
        }),
      };
    }),
  ];

  const alsoAuthored = (variant: MergeRequestVariant, count: number): WorldMergeRequest[] =>
    mergeRequests
      .filter((mergeRequest) => mergeRequest.variant === 'Authored')
      .slice(0, count)
      .map((mergeRequest) => ({ ...mergeRequest, variant }));

  const everyMergeRequest = [
    ...mergeRequests,
    ...alsoAuthored('Assigned', volumes.authoredAndAssignedMergeRequests),
    ...alsoAuthored('Reviewed', volumes.authoredAndReviewedMergeRequests),
  ];

  const achievementOf = (id: number, name: string, group: WorldGroup | null): WorldAchievement => ({
    name,
    description: id % 2 === 0 ? null : `Awarded for ${name.toLowerCase()}`,
    avatarUrl: `${instanceUrl}/uploads/-/system/achievements/achievement/avatar/${id}/award.png`,
    group,
  });
  const awarded = (achievement: WorldAchievement, createdAt: string, showOnProfile = true): WorldAward => ({
    createdAt,
    showOnProfile,
    achievement,
  });
  const repeated = achievementOf(1, 'Recurring Recognition', awardingGroup);

  const awards: WorldAward[] = [
    awarded(repeated, `${year}-04-01T09:00:00Z`),
    awarded(repeated, `${year}-08-01T09:00:00Z`),
    awarded(achievementOf(2, 'Private Recognition', closedAwardingGroup), `${year}-05-01T09:00:00Z`),
    awarded(achievementOf(3, 'Unreadable Recognition', null), `${year}-06-01T09:00:00Z`),
    awarded(achievementOf(4, 'Locked Recognition', lockedGroup), `${year}-07-01T09:00:00Z`),
    awarded(achievementOf(5, 'Hidden Recognition', awardingGroup), `${year}-09-01T09:00:00Z`, false),
    ...volumes.awardsPerAchievement.flatMap((count, index) => {
      const achievement = achievementOf(
        GENERATED_ACHIEVEMENT + index,
        ACHIEVEMENT_NAMES[index % ACHIEVEMENT_NAMES.length],
        awardingGroup,
      );
      return times(count, () => awarded(achievement, during(draw() < AWARD_IS_OF_THE_YEAR ? year : year - 1, draw())));
    }),
  ];

  return {
    instanceUrl,
    username,
    subjectId: userIdOf(username),
    year,
    capabilities,
    memberships: groups.slice(0, Math.max(2, volumes.groupMemberships)),
    groups: [...groups, awardingGroup, closedAwardingGroup, lockedGroup],
    projects,
    mergeRequests: everyMergeRequest,
    issues,
    epics,
    events: eventsIn(username, everyMergeRequest, issues),
    awards,
    openGroup,
    openProject,
    closedGroup,
    lockedGroup,
    closedProject,
    openMergeRequest,
    closedMergeRequest,
    openIssue,
    closedIssue,
    epic: epics[0],
  };
};

const LANDMARKS_ONLY: WorldVolumes = {
  groups: 2,
  groupMemberships: 2,
  projects: 2,
  mergeRequestProjects: 2,
  authoredMergeRequests: 1,
  reviewedMergeRequests: 1,
  assignedMergeRequests: 0,
  authoredAndAssignedMergeRequests: 0,
  authoredAndReviewedMergeRequests: 0,
  issueProjects: 2,
  authoredIssues: 1,
  assignedIssues: 1,
  epics: 1,
  collaborators: 0,
  awardsPerAchievement: [],
};

/** The volumes of one recorded gather: gitlab.com, a full year, 2784 requests. */
const MEASURED: WorldVolumes = {
  groups: 132,
  groupMemberships: 12,
  projects: 249,
  mergeRequestProjects: 10,
  authoredMergeRequests: 41,
  reviewedMergeRequests: 104,
  assignedMergeRequests: 41,
  // Every merge request assigned to the subject was its own, and one was in all three roles.
  authoredAndAssignedMergeRequests: 41,
  authoredAndReviewedMergeRequests: 1,
  issueProjects: 13,
  authoredIssues: 29,
  assignedIssues: 18,
  epics: 3,
  collaborators: 53,
  // One gitlab.com profile's 12 awards: one achievement awarded six times, six once, all from one public group.
  awardsPerAchievement: [6, 1, 1, 1, 1, 1, 1],
};

const DEMO: WorldVolumes = {
  groups: 40,
  groupMemberships: 12,
  projects: 60,
  mergeRequestProjects: 8,
  authoredMergeRequests: 130,
  reviewedMergeRequests: 90,
  assignedMergeRequests: 45,
  authoredAndAssignedMergeRequests: 40,
  authoredAndReviewedMergeRequests: 1,
  issueProjects: 8,
  authoredIssues: 60,
  assignedIssues: 40,
  epics: 10,
  collaborators: 24,
  awardsPerAchievement: [3, 1, 1, 1],
};

export const WORLD = buildWorld(LANDMARKS_ONLY);

export const demoWorld = (subject: WorldSubject): World => buildWorld(DEMO, subject);

export const openProjects = (count: number, named: string): WorldProject[] =>
  Array.from({ length: count }, (_, index) => ({
    ...WORLD.openProject,
    id: 4000 + index,
    gid: `gid://gitlab/Project/${4000 + index}`,
    fullPath: `${WORLD.openGroup.fullPath}/${named}-${index}`,
    name: `${named} ${index}`,
  }));

export const CALIBRATED_WORLD = buildWorld(MEASURED);

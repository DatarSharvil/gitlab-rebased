/**
 * The population the synthetic GitLab answers for, at the volumes a real account was measured at.
 *
 * Every figure below was read off one recording of a real gather — gitlab.com, a full year, 2784
 * requests of which 2449 were distinct — taken with `pnpm tape:record` and kept out of this
 * repository. Each is quoted where it is used, so a figure somebody changes has to be argued
 * against the measurement it replaces rather than adjusted until a test passes. One account is not
 * a distribution: these describe the shape of one real run, and a second recording widens them.
 *
 * A world is built from its volumes and from nothing else. There is no clock and no shared
 * generator behind it, because what a run over it publishes is compared byte for byte against a
 * committed capture, and a fixed point that moves on its own is not one.
 *
 * An issue names the merge requests it is related to, and a merge request the issues, by id rather
 * than by reference: the two point at each other, and a world that held the cycle would be one no
 * comparison could walk.
 */

import { dealt, drawnFrom, type Measured, pick, sequence, shuffled, weighted } from './measured';

export type Visibility = 'public' | 'private';

export interface WorldGroup {
  readonly id: number;
  readonly gid: string;
  readonly fullPath: string;
  readonly visibility: Visibility;
}

export interface WorldProject {
  readonly id: number;
  readonly gid: string;
  readonly fullPath: string;
  readonly name: string;
  readonly visibility: Visibility;
  readonly group: WorldGroup;
}

export interface WorldPipeline {
  /** Null for a pipeline that has not finished, which is the state its status is worth reading in. */
  readonly duration: number | null;
  readonly status: string;
  readonly totalJobs: number;
  readonly failedJobsCount: number;
}

export type MergeRequestVariant = 'Authored' | 'Reviewed' | 'Assigned';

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
  /** One entry per note and per commit: the length is the measured count, the entry is who it is by. */
  readonly noteAuthors: readonly string[];
  readonly commitAuthors: readonly string[];
  readonly pipelines: readonly WorldPipeline[];
  /** The issues this merge request closes or mentions, by issue id. */
  readonly relatedIssues: readonly string[];
}

export type IssueVariant = 'Authored' | 'Assigned' | 'Related';

export interface WorldIssue {
  readonly gid: string;
  readonly iid: string;
  /** Which of the two searches finds it, or neither: the third kind is reached only by the graph. */
  readonly variant: IssueVariant;
  readonly project: WorldProject;
  readonly title: string;
  readonly createdAt: string;
  readonly closedAt: string | null;
  readonly state: 'opened' | 'closed';
  readonly confidential: boolean;
  readonly author: string;
  readonly assignees: readonly string[];
  readonly weight: number | null;
  readonly labels: readonly string[];
  readonly milestone: string | null;
  readonly noteAuthors: readonly string[];
  readonly epic: WorldEpic | undefined;
  /** The graph's two edges out of an issue: other issues, and merge requests, both by id. */
  readonly links: readonly string[];
  readonly relatedMergeRequests: readonly string[];
}

export interface WorldEpic {
  readonly gid: string;
  readonly iid: string;
  readonly group: WorldGroup;
  readonly title: string;
  readonly createdAt: string;
  readonly author: string;
  readonly participants: readonly string[];
  readonly noteAuthors: readonly string[];
}

export interface WorldCollaborator {
  readonly username: string;
  readonly starred: readonly WorldProject[];
}

export interface World {
  readonly instanceUrl: string;
  readonly username: string;
  readonly year: number;
  /** The groups the subject belongs to, which is where the search for its epics starts. */
  readonly memberships: readonly WorldGroup[];
  readonly groups: readonly WorldGroup[];
  readonly projects: readonly WorldProject[];
  readonly mergeRequests: readonly WorldMergeRequest[];
  readonly issues: readonly WorldIssue[];
  readonly epics: readonly WorldEpic[];
  readonly collaborators: readonly WorldCollaborator[];
  /** The subject's own stars, which the starred-projects panel intersects with each collaborator's. */
  readonly starred: readonly WorldProject[];
  /** A group the subject belongs to, and one it does not: the two the refusal suites name. */
  readonly openGroup: WorldGroup;
  readonly openProject: WorldProject;
  readonly closedGroup: WorldGroup;
  readonly closedProject: WorldProject;
  /** The subject's own merge request, and one it reviewed in a fork it cannot read. */
  readonly openMergeRequest: WorldMergeRequest;
  readonly closedMergeRequest: WorldMergeRequest;
  readonly openIssue: WorldIssue;
  readonly closedIssue: WorldIssue;
  /** Related to the open merge request, and in the project the subject cannot read. */
  readonly foreignIssue: WorldIssue;
  readonly epic: WorldEpic;
}

/** How many of each thing the world holds, the landmarks counted among them. */
export interface WorldVolumes {
  readonly groups: number;
  readonly groupMemberships: number;
  readonly projects: number;
  readonly mergeRequestProjects: number;
  readonly authoredMergeRequests: number;
  readonly reviewedMergeRequests: number;
  readonly assignedMergeRequests: number;
  readonly issueProjects: number;
  readonly authoredIssues: number;
  readonly assignedIssues: number;
  /** Issues the subject has no part in, which the graph reaches by walking out from one it does. */
  readonly relatedIssues: number;
  readonly relatedIssueProjects: number;
  readonly epics: number;
  readonly collaborators: number;
  readonly starredProjects: number;
  /** And of those, how many the subject stars too. */
  readonly subjectStarredProjects: number;
}

/* The measurements: one row per figure, each the quantiles of it over the recording named above. */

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
/** Over 141 merge requests, mean 1.01. */
const RELATED_ISSUES_PER_MERGE_REQUEST: Measured = [0, 0, 1, 1, 1, 2, 3, 5, 5];
/** Over 45 issues, mean 4.29. */
const NOTES_PER_ISSUE: Measured = [0, 0, 1, 3, 6, 10, 17, 25, 25];
/** Over 256 issues, mean 1.38. */
const LINKS_PER_ISSUE: Measured = [0, 0, 0, 0, 1, 3, 4, 12, 55];
/** Over 256 issues, mean 1.66. */
const RELATED_MERGE_REQUESTS_PER_ISSUE: Measured = [0, 0, 0, 1, 2, 4, 5, 15, 20];
/** Over 53 collaborators, mean 6.42. */
const STARRED_PROJECTS_PER_COLLABORATOR: Measured = [0, 0, 0, 1, 8, 15, 30, 41, 51];
/** Over 506 changed files, mean 14.99 added and 8.00 deleted. */
const ADDITIONS_PER_FILE: Measured = [0, 1, 1, 4, 12, 41, 75, 153, 437];
const DELETIONS_PER_FILE: Measured = [0, 0, 0, 1, 4, 11, 29, 144, 309];
/** Over 47 issues, mean 3.45; and over the 145 merge requests the label query answered for, 3.16. */
const LABELS_PER_ISSUE: Measured = [0, 1, 1, 3, 5, 7, 8, 9, 9];
const LABELS_PER_MERGE_REQUEST: Measured = [0, 0, 1, 4, 4, 4, 5, 12, 13];
/** Over 47 issues, mean 1.02. The subject is the first of them on an issue assigned to it. */
const ASSIGNEES_PER_ISSUE: Measured = [0, 0, 0, 1, 1, 2, 3, 13, 13];
/** The whole sample, which is two epics: they carried 5 participants and 11. */
const PARTICIPANTS_PER_EPIC: Measured = [5, 5, 5, 5, 8, 11, 11, 11, 11];

/**
 * 186 merge requests over 10 projects, and that concentration is itself a finding: a merge
 * request's own project is a cache hit after the first few, so the projects a run spends its
 * lookups on are not the ones it found merge requests in.
 */
const MERGE_REQUESTS_PER_PROJECT = [140, 14, 7, 6, 5, 4, 4, 3, 2, 1];

/* The proportions, each off the same recording — read from it, or where said so, folded out of it. */

/** 216 of the 249 projects looked up were public, 31 private and 2 internal — the last two alike here. */
const PROJECT_IS_PUBLIC = 216 / 249;
/** 128 of the 132 groups looked up were public. */
const GROUP_IS_PUBLIC = 128 / 132;
/** 34 of the subject's 47 issues were closed, and 12 of them confidential. */
const ISSUE_IS_CLOSED = 34 / 47;
const ISSUE_IS_CONFIDENTIAL = 12 / 47;
/** 9 of the 142 issues reached through a merge request were confidential. */
const RELATED_ISSUE_IS_CONFIDENTIAL = 9 / 142;
/** 2 of the 47 carried a milestone, and 1 a weight — that one weighed 140, which is the sample. */
const ISSUE_HAS_MILESTONE = 2 / 47;
const ISSUE_HAS_WEIGHT = 1 / 47;
const ISSUE_WEIGHT = 140;
/** 6 of the 145 merge requests the label query answered for carried a milestone. */
const MERGE_REQUEST_HAS_MILESTONE = 6 / 145;
/** 518 of 525 pipelines reported a duration; the rest had not finished. */
const PIPELINE_REPORTS_DURATION = 518 / 525;

/**
 * Replaces the mix over 10171 jobs, which went with the walk that fetched them. The recording
 * predates the `status` field, so this is folded out of it rather than read off it: GitLab's own
 * precedence over a pipeline's jobs — any failure fails it, else any cancellation cancels it, else
 * all-skipped skips it — applied to the 519 recorded pipelines that held a job. Neither `SKIPPED`
 * nor `MANUAL` survives that fold, because a fifth of the pipelines carry a failure.
 */
const PIPELINE_STATUSES: readonly (readonly [string, number])[] = [
  ['SUCCESS', 406],
  ['FAILED', 108],
  ['CANCELED', 5],
];

const GROUP_NAMES = ['acme-platform', 'acme-frontend', 'acme-infra', 'open-tooling'];
const PROJECT_NAMES = ['api-gateway', 'web-client', 'design-system', 'runner-images', 'docs-site', 'auth-service'];
const GIVEN_NAMES = ['ada', 'bo', 'cleo', 'dara', 'esme', 'finn', 'gita', 'hugo'];
const FAMILY_NAMES = ['okoro', 'petrov', 'quinn', 'rios', 'sato', 'tran', 'ulloa', 'vance'];
// Thirteen, because a merge request carried thirteen: a shorter pool caps the draw below the
// measurement and quietly turns the tail into the pool's length.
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
// A versioned directory and an extensionless file, because both are shapes a language chart gets
// wrong, and `fixtures/world.ts` says why at more length.
const SOURCE_PATHS = [
  'src/cli/client.ts',
  'src/web/pages/index.astro',
  'doc/CLI.md',
  'spec/fixtures/api.v2/one.yml',
  'Gemfile',
];

/** Ids above every landmark's, so a generated object is never mistaken for a named one. */
const GENERATED_GROUP = 2000;
const GENERATED_PROJECT = 3000;
const GENERATED_MERGE_REQUEST = 10_000;
const GENERATED_ISSUE = 50_000;
const GENERATED_EPIC = 90_000;

const INSTANCE_URL = 'https://gitlab.example.com';
const USERNAME = 'test-user';
const YEAR = 2026;

const times = <T>(count: number, build: (index: number) => T): T[] =>
  Array.from({ length: Math.max(0, Math.round(count)) }, (_, index) => build(index));

/**
 * A share of the year, floored to the minute. Spread rather than lifelike: nothing in this world
 * reads a weekday or an hour, and what a spread buys is a run whose charts are drawn from more
 * than one bar.
 */
const during = (year: number, draw: number): string => {
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1) - 1;
  return new Date(Math.floor((start + draw * (end - start)) / 60_000) * 60_000).toISOString();
};

const before = (timestamp: string, hours: number): string =>
  new Date(Math.floor((new Date(timestamp).getTime() - hours * 3_600_000) / 60_000) * 60_000).toISOString();

/** The edges are drawn once every record they point at exists, so they are filled rather than built. */
type Edged<T> = Omit<T, 'links' | 'relatedMergeRequests'> & { links: string[]; relatedMergeRequests: string[] };

export const buildWorld = (volumes: WorldVolumes): World => {
  const draw = sequence(20261201);

  const openGroup: WorldGroup = { id: 2, gid: 'gid://gitlab/Group/2', fullPath: 'open-group', visibility: 'public' };
  const closedGroup: WorldGroup = {
    id: 4,
    gid: 'gid://gitlab/Group/4',
    fullPath: 'closed-group',
    visibility: 'private',
  };
  const openProject: WorldProject = {
    id: 1,
    gid: 'gid://gitlab/Project/1',
    fullPath: 'open-group/open-project',
    name: 'Open Project',
    visibility: 'public',
    group: openGroup,
  };
  // Public, and unreachable: the run is refused it rather than told it is private, which is the
  // arrival this project is here for.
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
        visibility: draw() < GROUP_IS_PUBLIC ? ('public' as const) : ('private' as const),
      };
    }),
  ];
  /** The groups a generated project or epic sits in: the landmarks keep theirs to themselves. */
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

  /** The subject writes some of its own notes and commits, as it does in a real account. */
  const people = [USERNAME, ...collaborators];
  const someone = (): string => pick(people, draw());

  const labelsFrom = (measured: Measured, id: number): string[] =>
    times(drawnFrom(measured, draw()), (index) => LABELS[(id + index) % LABELS.length]);

  const issueAt = (
    id: number,
    variant: IssueVariant,
    project: WorldProject,
    kind: { confidential: number; notes: number },
  ): Edged<WorldIssue> => {
    const createdAt = during(YEAR, draw());
    const closed = draw() < ISSUE_IS_CLOSED;

    return {
      gid: `gid://gitlab/Issue/${id}`,
      iid: String(id),
      variant,
      project,
      title: `An ordinary issue title ${id}`,
      createdAt,
      closedAt: closed ? during(YEAR, draw()) : null,
      state: closed ? 'closed' : 'opened',
      confidential: draw() < kind.confidential,
      author: variant === 'Authored' ? USERNAME : someone(),
      // The subject is the first assignee of an issue assigned to it, and the measured count
      // covers it, so an issue that would have had one assignee has the subject and nobody else.
      assignees: [
        ...(variant === 'Assigned' ? [USERNAME] : []),
        ...times(drawnFrom(ASSIGNEES_PER_ISSUE, draw()) - (variant === 'Assigned' ? 1 : 0), () => someone()),
      ],
      weight: draw() < ISSUE_HAS_WEIGHT ? ISSUE_WEIGHT : null,
      labels: labelsFrom(LABELS_PER_ISSUE, id),
      milestone: draw() < ISSUE_HAS_MILESTONE ? pick(MILESTONES, draw()) : null,
      noteAuthors: times(kind.notes, () => someone()),
      epic: undefined,
      links: [],
      relatedMergeRequests: [],
    };
  };

  const landmarkIssue = (id: number, iid: string, variant: IssueVariant, project: WorldProject): Edged<WorldIssue> => ({
    gid: `gid://gitlab/Issue/${id}`,
    iid,
    variant,
    project,
    title: 'An ordinary issue title',
    createdAt: `${YEAR}-03-01T00:00:00Z`,
    closedAt: null,
    state: 'opened',
    confidential: false,
    author: variant === 'Authored' ? USERNAME : 'someone-else',
    assignees: variant === 'Assigned' ? [USERNAME] : [],
    weight: null,
    labels: [],
    milestone: null,
    noteAuthors: [],
    epic: undefined,
    links: [],
    relatedMergeRequests: [],
  });

  const openIssue = landmarkIssue(500, '5', 'Authored', openProject);
  const closedIssue = landmarkIssue(600, '6', 'Assigned', closedProject);
  const foreignIssue = landmarkIssue(700, '7', 'Related', closedProject);

  // The subject's own issues, over the projects it files them in. An apportionment rather than a
  // measurement: 47 issues over 13 projects was measured, how they divided between them was not.
  const issueProjects = projects.slice(0, Math.max(1, volumes.issueProjects));
  const ownIssues = times(volumes.authoredIssues + volumes.assignedIssues - 2, (index) =>
    issueAt(
      GENERATED_ISSUE + index,
      index < volumes.authoredIssues - 1 ? 'Authored' : 'Assigned',
      issueProjects[index % issueProjects.length],
      { confidential: ISSUE_IS_CONFIDENTIAL, notes: drawnFrom(NOTES_PER_ISSUE, draw()) },
    ),
  );

  // And the issues the subject has no part in, which the graph only ever reaches by walking out
  // from one it does. 256 of them over 18 projects: the graph is the heaviest processor of the ten
  // because of what it asks per issue, not because of the projects they are in.
  const graphProjects = projects.slice(0, Math.max(1, volumes.relatedIssueProjects));
  const otherIssues = times(volumes.relatedIssues - 1, (index) =>
    issueAt(GENERATED_ISSUE + ownIssues.length + index, 'Related', graphProjects[index % graphProjects.length], {
      confidential: RELATED_ISSUE_IS_CONFIDENTIAL,
      notes: drawnFrom(NOTES_PER_ISSUE, draw()),
    }),
  );

  const issues = [openIssue, closedIssue, foreignIssue, ...ownIssues, ...otherIssues];

  const epics: WorldEpic[] = [
    {
      gid: 'gid://gitlab/Epic/900',
      iid: '9',
      group: openGroup,
      title: 'An ordinary epic title',
      createdAt: `${YEAR}-03-01T00:00:00Z`,
      author: USERNAME,
      participants: [],
      noteAuthors: [],
    },
    ...times(volumes.epics - 1, (index) => {
      const id = GENERATED_EPIC + index;
      return {
        gid: `gid://gitlab/Epic/${id}`,
        iid: String(id),
        group: hostGroups[index % hostGroups.length],
        title: `An ordinary epic title ${id}`,
        createdAt: during(YEAR, draw()),
        author: someone(),
        participants: times(drawnFrom(PARTICIPANTS_PER_EPIC, draw()), () => someone()),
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
    createdAt: `${YEAR}-03-01T00:00:00Z`,
    mergedAt: `${YEAR}-03-02T00:00:00Z`,
    author: USERNAME,
    reviewers: [],
    diffStats: [{ additions: 4, deletions: 1, path: 'src/cli/client.ts' }],
    labels: [],
    milestone: null,
    noteAuthors: [],
    commitAuthors: [],
    pipelines: [],
    relatedIssues: [openIssue.gid, foreignIssue.gid],
  };
  const closedMergeRequest: WorldMergeRequest = {
    ...openMergeRequest,
    gid: 'gid://gitlab/MergeRequest/20',
    iid: '2',
    variant: 'Reviewed',
    project: closedProject,
  };

  // Which project each merge request sits in: the measured shares, dealt and then shuffled, so the
  // concentration is the one that was measured without the variants following from it.
  const workedIn = projects.slice(0, Math.max(1, volumes.mergeRequestProjects));
  const variants: MergeRequestVariant[] = [
    ...times(volumes.authoredMergeRequests - 1, () => 'Authored' as const),
    ...times(volumes.reviewedMergeRequests - 1, () => 'Reviewed' as const),
    ...times(volumes.assignedMergeRequests, () => 'Assigned' as const),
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
      const mergedAt = during(YEAR, draw());

      return {
        gid: `gid://gitlab/MergeRequest/${id}`,
        iid: String(id),
        variant,
        project: placements[index] ?? workedIn[0],
        title: `An ordinary merge request title ${id}`,
        createdAt: before(mergedAt, drawnFrom(HOURS_OPEN, draw())),
        mergedAt,
        author: variant === 'Authored' ? USERNAME : someone(),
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
          // One draw decides both, because they are one fact: a pipeline that reports no duration
          // is one still running, and a running pipeline is the only thing `RUNNING` can be.
          const finished = draw() < PIPELINE_REPORTS_DURATION;
          const status = finished ? weighted(PIPELINE_STATUSES, draw()) : 'RUNNING';
          const totalJobs = drawnFrom(JOBS_PER_PIPELINE, draw());
          return {
            duration: finished ? drawnFrom(PIPELINE_SECONDS, draw()) : null,
            status,
            totalJobs,
            // Bounded by the jobs there are: the two are drawn from separate measurements, and a
            // pipeline of one job that failed four of them is a corpus no instance would answer.
            failedJobsCount:
              status === 'FAILED' ? Math.min(totalJobs, drawnFrom(FAILED_JOBS_PER_FAILED_PIPELINE, draw())) : 0,
          };
        }),
        relatedIssues: times(drawnFrom(RELATED_ISSUES_PER_MERGE_REQUEST, draw()), (offset) => {
          return issues[(index * 3 + offset) % issues.length].gid;
        }),
      };
    }),
  ];

  // Both of the graph's edges out of an issue, filled once every record they point at exists.
  for (const [index, issue] of issues.entries()) {
    issue.links = times(
      drawnFrom(LINKS_PER_ISSUE, draw()),
      (offset) => issues[(index * 7 + offset + 1) % issues.length].gid,
    );
    issue.relatedMergeRequests = times(
      drawnFrom(RELATED_MERGE_REQUESTS_PER_ISSUE, draw()),
      (offset) => mergeRequests[(index * 5 + offset) % mergeRequests.length].gid,
    );
  }

  /**
   * The stars, which is where a run meets nearly every project it looks up: eighteen projects hold
   * every record the subject has a part in, and two hundred and thirty more arrive one at a time on
   * the profiles of the people who wrote them. Taken off the far end for that reason — the 240
   * starred projects overlapped the ones the records sit in by 10, and these by 9.
   *
   * Dealt off a cursor rather than drawn, which is a trade worth naming: the distinct count is the
   * measured one and every starrable project is starred, but a project is starred once or twice
   * where a real one was starred 1.42 times on average and up to 13. So the lookups a run makes are
   * the measured number and the hits it takes are a floor, and a change that wins by caching a star
   * better wins less here than it will against a real account.
   */
  const starrable = projects.slice(Math.max(0, projects.length - volumes.starredProjects));
  let star = 0;
  const starring: WorldCollaborator[] = collaborators.map((username) => ({
    username,
    starred: times(drawnFrom(STARRED_PROJECTS_PER_COLLABORATOR, draw()), () => starrable[star++ % starrable.length]),
  }));

  /**
   * And the subject's own, off the same cursor after the collaborators, so every one is a project a
   * collaborator starred too. Counted rather than drawn from the distribution above, because that
   * distribution comes up empty two times in five and an empty list is what this one rules out.
   *
   * Shared to the last star, which is the trade: the overlap and the subject's own list are one
   * list here, so a change that tells them apart measures as free. The recording's subject
   * overlapped on the single project it starred, which is all it says about how far apart they run.
   */
  const starred = times(volumes.subjectStarredProjects, () => starrable[star++ % starrable.length]);

  return {
    instanceUrl: INSTANCE_URL,
    username: USERNAME,
    year: YEAR,
    memberships: groups.slice(0, Math.max(2, volumes.groupMemberships)),
    groups,
    projects,
    mergeRequests,
    issues,
    epics,
    collaborators: starring,
    starred,
    openGroup,
    openProject,
    closedGroup,
    closedProject,
    openMergeRequest,
    closedMergeRequest,
    openIssue,
    closedIssue,
    foreignIssue,
    epic: epics[0],
  };
};

/**
 * The named objects and nothing else: one project the subject belongs to and one it does not,
 * which is the smallest world that fills both buckets. The suites that vary what a run is refused
 * read this one, because what they assert is the shape of a refusal rather than a volume, and two
 * projects state that shape in records a reader can count.
 */
export const LANDMARKS_ONLY: WorldVolumes = {
  groups: 2,
  groupMemberships: 2,
  projects: 2,
  mergeRequestProjects: 2,
  authoredMergeRequests: 1,
  reviewedMergeRequests: 1,
  assignedMergeRequests: 0,
  issueProjects: 2,
  authoredIssues: 1,
  assignedIssues: 1,
  relatedIssues: 1,
  relatedIssueProjects: 2,
  epics: 1,
  collaborators: 0,
  starredProjects: 0,
  subjectStarredProjects: 0,
};

/**
 * And the volumes one real account was measured at, which is what the reference run is driven
 * through. Each is from the recording named at the top of this file:
 *
 * - 41 authored, 104 reviewed and 41 assigned merge requests, over 10 projects
 * - 29 authored and 18 assigned issues, over 13 projects
 * - 249 distinct projects looked up, in 132 groups, of which the subject belongs to 12
 * - 53 collaborators, between them starring 240 of those projects
 * - 256 issues walked by the graph, over 18 projects, of which 47 are the subject's own
 * - 3 epics, over the groups the epic search asked
 *
 * All but `subjectStarredProjects`. The recording holds the subject's stars too — its profile came
 * back in the same batch as the collaborators' — but it starred one project and that project was
 * private, so none of it survives publication. The collaborators' mean stands in, 6.42 rounded
 * down.
 */
export const MEASURED: WorldVolumes = {
  groups: 132,
  groupMemberships: 12,
  projects: 249,
  mergeRequestProjects: 10,
  authoredMergeRequests: 41,
  reviewedMergeRequests: 104,
  assignedMergeRequests: 41,
  issueProjects: 13,
  authoredIssues: 29,
  assignedIssues: 18,
  relatedIssues: 209,
  relatedIssueProjects: 18,
  epics: 3,
  collaborators: 53,
  starredProjects: 240,
  subjectStarredProjects: 6,
};

/** The world the refusal suites read. */
export const WORLD = buildWorld(LANDMARKS_ONLY);

/**
 * More public projects than a landmark world holds, for the suites that assert what a volume of
 * them costs rather than what one of them is. A `WorldVolumes` cannot serve these: `projects` is
 * what the whole measured world is built to scale, and a suite counting requests wants a count it
 * chose.
 */
export const openProjects = (count: number, named: string): WorldProject[] =>
  Array.from({ length: count }, (_, index) => ({
    ...WORLD.openProject,
    id: 4000 + index,
    gid: `gid://gitlab/Project/${4000 + index}`,
    fullPath: `${WORLD.openGroup.fullPath}/${named}-${index}`,
    name: `${named} ${index}`,
  }));

/** And the one the reference run is measured over. */
export const CALIBRATED_WORLD = buildWorld(MEASURED);
